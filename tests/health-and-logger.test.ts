import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockQueryRaw = vi.fn();

vi.mock('@/infrastructure/database/prisma/client', () => ({
  prisma: {
    $queryRaw: (...args: unknown[]) => mockQueryRaw(...args),
  },
}));

describe('Phase 8 Observability: /api/health & Structured PII-Free Logger', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('GET /api/health', () => {
    it('returns 200 ok with database latency when PostgreSQL responds to SELECT 1', async () => {
      mockQueryRaw.mockResolvedValue([{ '?column?': 1 }]);
      const { GET } = await import('@/app/api/health/route');
      const res = await GET();
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.status).toBe('ok');
      expect(body.checks.database.status).toBe('up');
      expect(typeof body.checks.database.latencyMs).toBe('number');
      expect(typeof body.uptimeSeconds).toBe('number');
      expect(body.version).toBeTruthy();
    });

    it('returns 503 degraded without leaking connection string when database fails', async () => {
      mockQueryRaw.mockRejectedValue(
        new Error('Connection failed: postgresql://secret_user:super_secret_pw@db.internal:5432/replate')
      );
      const { GET } = await import('@/app/api/health/route');
      const res = await GET();
      expect(res.status).toBe(503);
      const body = await res.json();
      expect(body.status).toBe('degraded');
      expect(body.checks.database.status).toBe('down');
      expect(JSON.stringify(body)).not.toContain('super_secret_pw');
    });
  });

  describe('Structured PII-Free Logger', () => {
    it('recursively redacts PII and secrets while keeping operational metadata', async () => {
      const { redactPii } = await import('@/lib/logger');
      const sanitized = redactPii({
        orderId: 'ord_123',
        latencyMs: 42,
        email: 'customer@replate.tr',
        passwordHash: '$2a$12$abcdef',
        nested: {
          phone: '+905551234567',
          authorization: 'Bearer eyJhbGciOi...',
          city: 'Karabük',
        },
        items: [{ menuItemId: 'mi_1', clientSecret: 'pi_123_secret_456' }],
      });

      expect(sanitized.orderId).toBe('ord_123');
      expect(sanitized.latencyMs).toBe(42);
      expect(sanitized.email).toBe('[REDACTED]');
      expect(sanitized.passwordHash).toBe('[REDACTED]');
      expect((sanitized.nested as Record<string, unknown>).phone).toBe('[REDACTED]');
      expect((sanitized.nested as Record<string, unknown>).authorization).toBe('[REDACTED]');
      expect((sanitized.nested as Record<string, unknown>).city).toBe('Karabük');
      const items = sanitized.items as Array<Record<string, unknown>>;
      expect(items[0].menuItemId).toBe('mi_1');
      expect(items[0].clientSecret).toBe('[REDACTED]');
    });

    it('emits structured JSON lines with level, timestamp, and redacted fields', async () => {
      const logSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
      const { logger } = await import('@/lib/logger');
      logger.info('checkout.completed', { orderId: 'ord_99', email: 'secret@example.com' });

      expect(logSpy).toHaveBeenCalledTimes(1);
      const payload = JSON.parse(String(logSpy.mock.calls[0][0]));
      expect(payload.level).toBe('info');
      expect(payload.message).toBe('checkout.completed');
      expect(payload.context.orderId).toBe('ord_99');
      expect(payload.context.email).toBe('[REDACTED]');
      expect(payload.timestamp).toBeTruthy();

      logSpy.mockRestore();
    });
  });
});
