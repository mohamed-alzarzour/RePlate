// Server-only helper for reading/writing global key-value platform configuration & cron state in SystemSetting.
import 'server-only';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/infrastructure/database/prisma/client';

export async function getSystemSetting<T>(key: string, fallback: T): Promise<T> {
  try {
    const delegate = (
      prisma as unknown as {
        systemSetting?: {
          findUnique?: (args: { where: { key: string } }) => Promise<{ value: unknown } | null>;
        };
      }
    ).systemSetting;
    if (!delegate?.findUnique) {
      return fallback;
    }
    const row = await delegate.findUnique({ where: { key } });
    if (!row || row.value === undefined || row.value === null) {
      return fallback;
    }
    return row.value as T;
  } catch {
    return fallback;
  }
}

export async function setSystemSetting(
  key: string,
  value: Prisma.InputJsonValue,
  updatedBy?: string | null
): Promise<boolean> {
  try {
    const delegate = (
      prisma as unknown as {
        systemSetting?: {
          upsert?: (args: {
            where: { key: string };
            create: { key: string; value: Prisma.InputJsonValue; updatedBy?: string | null };
            update: { value: Prisma.InputJsonValue; updatedBy?: string | null };
          }) => Promise<unknown>;
        };
      }
    ).systemSetting;
    if (!delegate?.upsert) {
      return false;
    }
    await delegate.upsert({
      where: { key },
      create: { key, value, updatedBy: updatedBy ?? null },
      update: { value, updatedBy: updatedBy ?? null },
    });
    return true;
  } catch {
    return false;
  }
}
