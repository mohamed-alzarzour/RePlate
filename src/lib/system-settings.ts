// Server-only helper for reading/writing global key-value platform configuration & cron state in SystemSetting.
import 'server-only';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/infrastructure/database/prisma/client';

export interface PlatformSettings {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  checkoutEnabled: boolean;
  registrationsEnabled: boolean;
  supportEmail: string;
  supportPhone: string;
  defaultServiceFeeRate: number;
  defaultTaxRate: number;
  defaultCommissionRate: number;
}

export const PLATFORM_CONFIG_KEY = 'platform_config';

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  maintenanceMode: false,
  maintenanceMessage: 'RePlate is undergoing scheduled maintenance. Please check back shortly.',
  checkoutEnabled: true,
  registrationsEnabled: true,
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'support@replate.com',
  supportPhone: '',
  defaultServiceFeeRate: 0.05,
  defaultTaxRate: 0.08,
  defaultCommissionRate: 0.15,
};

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

export async function getPlatformSettings(): Promise<PlatformSettings> {
  const stored = await getSystemSetting<Partial<PlatformSettings> | null>(
    PLATFORM_CONFIG_KEY,
    null
  );
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) {
    return { ...DEFAULT_PLATFORM_SETTINGS };
  }
  return {
    maintenanceMode:
      typeof stored.maintenanceMode === 'boolean'
        ? stored.maintenanceMode
        : DEFAULT_PLATFORM_SETTINGS.maintenanceMode,
    maintenanceMessage:
      typeof stored.maintenanceMessage === 'string' && stored.maintenanceMessage.trim().length > 0
        ? stored.maintenanceMessage.trim()
        : DEFAULT_PLATFORM_SETTINGS.maintenanceMessage,
    checkoutEnabled:
      typeof stored.checkoutEnabled === 'boolean'
        ? stored.checkoutEnabled
        : DEFAULT_PLATFORM_SETTINGS.checkoutEnabled,
    registrationsEnabled:
      typeof stored.registrationsEnabled === 'boolean'
        ? stored.registrationsEnabled
        : DEFAULT_PLATFORM_SETTINGS.registrationsEnabled,
    supportEmail:
      typeof stored.supportEmail === 'string' && stored.supportEmail.trim().length > 0
        ? stored.supportEmail.trim()
        : DEFAULT_PLATFORM_SETTINGS.supportEmail,
    supportPhone:
      typeof stored.supportPhone === 'string'
        ? stored.supportPhone.trim()
        : DEFAULT_PLATFORM_SETTINGS.supportPhone,
    defaultServiceFeeRate:
      typeof stored.defaultServiceFeeRate === 'number' &&
      Number.isFinite(stored.defaultServiceFeeRate)
        ? stored.defaultServiceFeeRate
        : DEFAULT_PLATFORM_SETTINGS.defaultServiceFeeRate,
    defaultTaxRate:
      typeof stored.defaultTaxRate === 'number' && Number.isFinite(stored.defaultTaxRate)
        ? stored.defaultTaxRate
        : DEFAULT_PLATFORM_SETTINGS.defaultTaxRate,
    defaultCommissionRate:
      typeof stored.defaultCommissionRate === 'number' &&
      Number.isFinite(stored.defaultCommissionRate)
        ? stored.defaultCommissionRate
        : DEFAULT_PLATFORM_SETTINGS.defaultCommissionRate,
  };
}

export const getSystemSettings = getPlatformSettings;

export async function updatePlatformSettings(
  partial: Partial<PlatformSettings>,
  updatedBy?: string | null
): Promise<PlatformSettings> {
  const current = await getPlatformSettings();
  const next: PlatformSettings = {
    ...current,
    ...partial,
  };
  await setSystemSetting(
    PLATFORM_CONFIG_KEY,
    next as unknown as Prisma.InputJsonValue,
    updatedBy
  );
  return next;
}
