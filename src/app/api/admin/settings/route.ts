// API Route: GET / PUT /api/admin/settings - Global Platform System Settings (Tier-1 Global Super Admin only for writes)
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin-auth';
import { createAuditLog, getClientIP } from '@/lib/auditLog';
import { buildRichAuditDetails, computeFieldChanges } from '@/lib/audit-log-formatter';
import { getPlatformSettings, updatePlatformSettings } from '@/lib/system-settings';

const updateSettingsSchema = z.object({
  maintenanceMode: z.boolean().optional(),
  maintenanceMessage: z.string().trim().min(3).max(400).optional(),
  checkoutEnabled: z.boolean().optional(),
  registrationsEnabled: z.boolean().optional(),
  supportEmail: z.string().trim().email('Please provide a valid support email address').optional(),
  supportPhone: z.string().trim().max(40).optional(),
  defaultServiceFeeRate: z.coerce.number().min(0).max(0.5).optional(),
  defaultTaxRate: z.coerce.number().min(0).max(0.5).optional(),
  defaultCommissionRate: z.coerce.number().min(0).max(0.6).optional(),
});

export async function GET() {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const settings = await getPlatformSettings();
    return NextResponse.json({
      settings,
      canEdit: authRes.ctx.isGlobal,
      adminTier: authRes.ctx.adminTier,
    });
  } catch (error) {
    console.error('[AdminSettings GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to load platform settings' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    if (!ctx.isGlobal) {
      return NextResponse.json(
        { error: 'Only Global Super Administrators can modify platform system settings.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = updateSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid settings payload' },
        { status: 400 }
      );
    }

    const before = await getPlatformSettings();
    const updated = await updatePlatformSettings(parsed.data, ctx.adminId);

    const changes = computeFieldChanges(
      before as unknown as Record<string, unknown>,
      updated as unknown as Record<string, unknown>,
      {
        maintenanceMode: 'Maintenance Mode',
        maintenanceMessage: 'Maintenance Banner',
        checkoutEnabled: 'Checkout Enabled',
        registrationsEnabled: 'Registrations Enabled',
        supportEmail: 'Support Contact Email',
        supportPhone: 'Support Contact Phone',
        defaultServiceFeeRate: 'Default Service Fee Rate',
        defaultTaxRate: 'Default Tax Rate',
        defaultCommissionRate: 'Default Commission Rate',
      }
    );

    await createAuditLog({
      action: 'SETTINGS_CHANGED',
      adminId: ctx.adminId,
      targetId: 'platform_config',
      targetType: 'SYSTEM',
      details: buildRichAuditDetails({
        summary: `Updated global platform system settings (${changes.length} field${changes.length === 1 ? '' : 's'} changed)`,
        entityName: 'Global Platform Settings',
        changes,
        metadata: {
          maintenanceMode: updated.maintenanceMode,
          checkoutEnabled: updated.checkoutEnabled,
          registrationsEnabled: updated.registrationsEnabled,
        },
      }),
      ipAddress: getClientIP(request),
    });

    return NextResponse.json({ success: true, settings: updated });
  } catch (error) {
    console.error('[AdminSettings PUT] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to update platform settings' }, { status: 500 });
  }
}
