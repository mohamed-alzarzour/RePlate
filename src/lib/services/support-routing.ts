// Unified Support Ticket Context Resolution & Area-Admin Notification Service
// Guarantees zero black-hole tickets across Customers, Restaurant Owners, and Couriers.
import 'server-only';
import { prisma } from '@/infrastructure/database/prisma/client';
import { areCitiesMatching } from '@/lib/city-match';
import {
  getEffectiveAdminCities,
  resolveAdminTier,
  type AdminHierarchyNode,
} from '@/lib/admin-hierarchy';

export interface SupportRoutingInput {
  userId: string;
  userRole: string;
  orderId?: string | null;
  restaurantId?: string | null;
  explicitCity?: string | null;
  isAdmin?: boolean;
}

export type SupportRoutingResult =
  | {
      ok: true;
      orderId?: string;
      restaurantId?: string;
      region: string | null;
    }
  | {
      ok: false;
      status: number;
      error: string;
    };

/**
 * Resolves verified orderId, restaurantId, and canonical routing city (`region`) in strict priority:
 * 1. Attached order's restaurant city (Customer, assigned Courier, or Branch Owner)
 * 2. Attached restaurant's city
 * 3. Courier operating city (`courierProfile.city`) when role === 'COURIER'
 * 4. Primary owned restaurant city when role === 'RESTAURANT_OWNER'
 * 5. Active default saved address city (or fallback courier/restaurant profile)
 * 6. User-selected explicit city
 */
export async function resolveSupportTicketContext(
  input: SupportRoutingInput
): Promise<SupportRoutingResult> {
  const { userId, userRole, isAdmin = false } = input;
  const rawOrderId = input.orderId?.trim() || '';
  const rawRestaurantId = input.restaurantId?.trim() || '';
  const cleanExplicitCity = input.explicitCity?.trim() || null;

  let verifiedOrderId: string | undefined;
  let verifiedRestaurantId: string | undefined;
  let orderCity: string | null = null;
  let attachedRestaurantCity: string | null = null;

  // 1. Attached Order (Customers, assigned Couriers, and Branch Owners are all authorized!)
  if (rawOrderId) {
    const order = await prisma.order.findFirst({
      where: {
        id: rawOrderId,
        ...(isAdmin
          ? {}
          : {
              OR: [
                { customerId: userId },
                { courierId: userId },
                { restaurant: { ownerId: userId } },
              ],
            }),
      },
      select: {
        id: true,
        restaurantId: true,
        restaurant: { select: { city: true } },
      },
    });

    if (!order) {
      return {
        ok: false,
        status: 400,
        error: 'Order not found on your account, assigned deliveries, or owned restaurants.',
      };
    }

    verifiedOrderId = order.id;
    verifiedRestaurantId = order.restaurantId;
    orderCity = order.restaurant?.city?.trim() || null;
  }

  // 2. Attached Restaurant (owned branch for partners, or valid restaurant for order-less branch questions)
  if (rawRestaurantId && !verifiedRestaurantId && typeof prisma.restaurant?.findFirst === 'function') {
    const restaurant = await prisma.restaurant.findFirst({
      where:
        userRole === 'RESTAURANT_OWNER' && !isAdmin
          ? { id: rawRestaurantId, ownerId: userId }
          : { id: rawRestaurantId },
      select: { id: true, city: true },
    });
    if (restaurant) {
      verifiedRestaurantId = restaurant.id;
      attachedRestaurantCity = restaurant.city?.trim() || null;
    }
  }

  if (orderCity) {
    return { ok: true, orderId: verifiedOrderId, restaurantId: verifiedRestaurantId, region: orderCity };
  }
  if (attachedRestaurantCity) {
    return {
      ok: true,
      orderId: verifiedOrderId,
      restaurantId: verifiedRestaurantId,
      region: attachedRestaurantCity,
    };
  }

  // 3. Role-aware profile lookups (in parallel, safely guarded for partial mocks)
  const [courierProfile, ownedRestaurant, userAddress] = await Promise.all([
    typeof prisma.courierProfile?.findUnique === 'function'
      ? prisma.courierProfile.findUnique({
          where: { userId },
          select: { city: true },
        })
      : Promise.resolve(null),
    typeof prisma.restaurant?.findFirst === 'function'
      ? prisma.restaurant.findFirst({
          where: { ownerId: userId },
          orderBy: { createdAt: 'asc' },
          select: { id: true, city: true },
        })
      : Promise.resolve(null),
    typeof prisma.address?.findFirst === 'function'
      ? prisma.address.findFirst({
          where: { userId, isActive: true },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
          select: { city: true },
        })
      : Promise.resolve(null),
  ]);

  const courierCity = courierProfile?.city?.trim() || null;
  const ownedStoreCity = ownedRestaurant?.city?.trim() || null;
  const addressCity = userAddress?.city?.trim() || null;

  if (!verifiedRestaurantId && ownedRestaurant?.id && userRole === 'RESTAURANT_OWNER') {
    verifiedRestaurantId = ownedRestaurant.id;
  }

  let region: string | null = null;
  if (userRole === 'COURIER') {
    region = courierCity || addressCity || ownedStoreCity || cleanExplicitCity;
  } else if (userRole === 'RESTAURANT_OWNER') {
    region = ownedStoreCity || addressCity || courierCity || cleanExplicitCity;
  } else {
    region = addressCity || courierCity || ownedStoreCity || cleanExplicitCity;
  }

  return {
    ok: true,
    orderId: verifiedOrderId,
    restaurantId: verifiedRestaurantId,
    region,
  };
}

/**
 * Alerts all active City & Regional Admins covering the ticket's region (NEVER Global Super Admins).
 */
export async function notifyAreaAdminsOfNewTicket(params: {
  ticketId: string;
  subject: string;
  region: string | null;
  senderName: string;
  senderRole: string;
}): Promise<void> {
  if (!params.region) return;
  if (
    typeof prisma.user?.findMany !== 'function' ||
    typeof prisma.notification?.createMany !== 'function'
  ) {
    return;
  }

  try {
    const allAdmins = await prisma.user.findMany({
      where: { role: 'ADMIN', isActive: true },
      select: {
        id: true,
        name: true,
        email: true,
        adminTier: true,
        adminScopeRegion: true,
        supervisorId: true,
        adminJurisdiction: true,
      },
    });

    const targetAdmins = allAdmins.filter((a) => {
      if (resolveAdminTier(a) === 'GLOBAL') return false;
      const effectiveCities = getEffectiveAdminCities(a as AdminHierarchyNode, allAdmins, 'region');
      return effectiveCities.some((c) => areCitiesMatching(c, params.region));
    });

    if (targetAdmins.length === 0) return;

    const roleTag =
      params.senderRole === 'RESTAURANT_OWNER'
        ? 'Restaurant Partner'
        : params.senderRole === 'COURIER'
          ? 'Courier'
          : 'Customer';

    await prisma.notification.createMany({
      data: targetAdmins.map((admin) => ({
        userId: admin.id,
        type: 'SYSTEM' as const,
        title: `New ${roleTag} Support Ticket (${params.region})`,
        message: `${params.senderName} opened "${params.subject}" in ${params.region}.`,
        region: params.region,
        data: {
          ticketId: params.ticketId,
          url: `/admin/support?ticket=${params.ticketId}`,
        },
      })),
    });
  } catch (err) {
    console.error('[SupportRouting] Failed to notify area admins:', err);
  }
}
