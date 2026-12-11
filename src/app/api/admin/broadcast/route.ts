// API Route: POST /api/admin/broadcast - Global Super Admin Targeted Platform Broadcasts
import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/infrastructure/database/prisma/client';
import { expandCityMatchers, requireAdmin } from '@/lib/admin-auth';
import { getPresetCitiesForRegion } from '@/lib/admin-hierarchy';
import { createAuditLog, getClientIP } from '@/lib/auditLog';
import { buildRichAuditDetails } from '@/lib/audit-log-formatter';

const broadcastSchema = z.object({
  audience: z.enum([
    'ALL_ADMINS',
    'REGIONAL_ADMINS',
    'CITY_ADMINS',
    'RESTAURANT_OWNERS',
    'COURIERS',
    'ALL_CUSTOMERS',
    'REGION_OR_CITY',
  ]),
  targetCityOrRegion: z
    .string()
    .trim()
    .max(100)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120),
  message: z.string().trim().min(5, 'Message must be at least 5 characters').max(1000),
  url: z
    .string()
    .trim()
    .max(200)
    .optional()
    .nullable()
    .refine((v) => !v || (v.startsWith('/') && !v.startsWith('//')), {
      message: 'Deep-link URL must be a relative path starting with /',
    }),
});

function buildAreaFilter(targetCityOrRegion: string): Prisma.UserWhereInput {
  const presetCities = getPresetCitiesForRegion(targetCityOrRegion);
  const matchers = expandCityMatchers([targetCityOrRegion, ...presetCities]);
  const cityOrs = matchers.map((c) => ({
    city: { equals: c, mode: 'insensitive' as const },
  }));
  return {
    OR: [
      { adminScopeRegion: { equals: targetCityOrRegion, mode: 'insensitive' } },
      { adminJurisdiction: { hasSome: matchers } },
      { addresses: { some: { isActive: true, OR: cityOrs } } },
      { ownedRestaurants: { some: { OR: cityOrs } } },
      { courierProfile: { is: { OR: cityOrs } } },
    ],
  };
}

export async function POST(request: NextRequest) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    if (!ctx.isGlobal) {
      return NextResponse.json(
        { error: 'Only Global Super Administrators can send platform broadcasts.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = broadcastSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid broadcast payload' },
        { status: 400 }
      );
    }

    const { audience, targetCityOrRegion, title, message, url } = parsed.data;
    if (audience === 'REGION_OR_CITY' && !targetCityOrRegion) {
      return NextResponse.json(
        { error: 'Please specify a target city or country/region for a regional broadcast.' },
        { status: 400 }
      );
    }

    const clauses: Prisma.UserWhereInput[] = [{ isActive: true }];

    switch (audience) {
      case 'ALL_ADMINS':
        clauses.push({ role: 'ADMIN' });
        break;
      case 'REGIONAL_ADMINS':
        clauses.push({ role: 'ADMIN', adminTier: 'REGION' });
        break;
      case 'CITY_ADMINS':
        clauses.push({ role: 'ADMIN', adminTier: 'CITY' });
        break;
      case 'RESTAURANT_OWNERS':
        clauses.push({ role: 'RESTAURANT_OWNER' });
        break;
      case 'COURIERS':
        clauses.push({ role: 'COURIER' });
        break;
      case 'ALL_CUSTOMERS':
        clauses.push({ role: 'CUSTOMER' });
        break;
      case 'REGION_OR_CITY':
        break;
    }

    if (targetCityOrRegion) {
      clauses.push(buildAreaFilter(targetCityOrRegion));
    }

    const recipients = await prisma.user.findMany({
      where: clauses.length === 1 ? clauses[0] : { AND: clauses },
      select: { id: true },
      take: 5000,
    });

    const uniqueIds = Array.from(new Set(recipients.map((r) => r.id)));
    if (uniqueIds.length > 0 && typeof prisma.notification?.createMany === 'function') {
      const BATCH_SIZE = 500;
      for (let i = 0; i < uniqueIds.length; i += BATCH_SIZE) {
        const chunk = uniqueIds.slice(i, i + BATCH_SIZE);
        await prisma.notification.createMany({
          data: chunk.map((userId) => ({
            userId,
            type: 'SYSTEM' as const,
            title,
            message,
            region: targetCityOrRegion || null,
            data: {
              broadcast: true,
              audience,
              ...(url ? { url } : {}),
            },
          })),
        });
      }
    }

    await createAuditLog({
      action: 'SYSTEM_BROADCAST_SENT',
      adminId: ctx.adminId,
      adminScopeRegion: targetCityOrRegion || null,
      targetId: `broadcast:${audience}:${Date.now()}`,
      targetType: 'SYSTEM',
      details: buildRichAuditDetails({
        summary: `Sent platform broadcast "${title}" to ${uniqueIds.length} recipient${uniqueIds.length === 1 ? '' : 's'} (${audience}${targetCityOrRegion ? ` · ${targetCityOrRegion}` : ''})`,
        entityName: title,
        city: targetCityOrRegion || null,
        metadata: {
          audience,
          targetCityOrRegion,
          recipientCount: uniqueIds.length,
          url: url || null,
        },
      }),
      ipAddress: getClientIP(request),
    });

    return NextResponse.json({
      success: true,
      recipientCount: uniqueIds.length,
      message: `Broadcast delivered to ${uniqueIds.length} active user${uniqueIds.length === 1 ? '' : 's'}.`,
    });
  } catch (error) {
    console.error('[AdminBroadcast POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to send broadcast' }, { status: 500 });
  }
}
