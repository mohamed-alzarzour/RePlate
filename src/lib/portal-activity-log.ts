// Server-only forensic activity logger for Restaurant Partners & Couriers (visible strictly to Admins).
import 'server-only';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/infrastructure/database/prisma/client';

export type PortalActivityRole = 'RESTAURANT_OWNER' | 'COURIER';

export interface PortalActivityInput {
  actorId: string;
  actorRole: PortalActivityRole;
  restaurantId?: string | null;
  orderId?: string | null;
  city?: string | null;
  action: string;
  summary: string;
  details?: Record<string, unknown> | null;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
}

/**
 * Records a non-blocking, immutable activity log entry for a Restaurant Partner or Courier.
 * Gracefully no-ops in unit tests where `prisma.portalActivityLog` is not mocked.
 */
export async function recordPortalActivity(input: PortalActivityInput): Promise<void> {
  try {
    const delegate = (
      prisma as unknown as {
        portalActivityLog?: {
          create?: (args: {
            data: {
              actorId: string;
              actorRole: string;
              restaurantId?: string | null;
              orderId?: string | null;
              city?: string | null;
              action: string;
              summary: string;
              details?: Prisma.InputJsonValue;
            };
          }) => Promise<unknown>;
        };
      }
    ).portalActivityLog;

    if (!delegate?.create) {
      return;
    }

    const mergedDetails: Record<string, unknown> = {
      ...(input.details ?? {}),
      ...(input.metadata ?? {}),
      ...(input.ipAddress ? { ipAddress: input.ipAddress } : {}),
    };
    const hasDetails = Object.keys(mergedDetails).length > 0;

    await delegate.create({
      data: {
        actorId: input.actorId,
        actorRole: input.actorRole,
        restaurantId: input.restaurantId ?? null,
        orderId: input.orderId ?? null,
        city: input.city ?? null,
        action: input.action,
        summary: input.summary,
        ...(hasDetails ? { details: mergedDetails as Prisma.InputJsonValue } : {}),
      },
    });
  } catch (error) {
    console.error(
      '[PortalActivityLog] Failed to record activity:',
      error instanceof Error ? error.message : 'Unknown'
    );
  }
}
