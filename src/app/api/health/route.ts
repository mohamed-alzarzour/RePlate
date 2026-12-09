// Health Check Endpoint: GET /api/health
// Verifies PostgreSQL connectivity and reports latency, uptime, and app version (200 ok / 503 degraded)
import { NextResponse } from 'next/server';
import { prisma } from '@/infrastructure/database/prisma/client';
import { logger } from '@/lib/logger';

export const dynamic = 'force-dynamic';

const APP_VERSION = process.env.npm_package_version || '1.0.0';

export async function GET() {
  const startedAt = Date.now();

  try {
    await prisma.$queryRaw`SELECT 1`;
    const latencyMs = Date.now() - startedAt;

    return NextResponse.json(
      {
        status: 'ok',
        version: APP_VERSION,
        uptimeSeconds: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
        checks: {
          database: {
            status: 'up',
            latencyMs,
          },
        },
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store, max-age=0' },
      }
    );
  } catch (error) {
    const latencyMs = Date.now() - startedAt;
    logger.error('health.database_unreachable', {
      latencyMs,
      errorName: error instanceof Error ? error.name : 'UnknownError',
    });

    return NextResponse.json(
      {
        status: 'degraded',
        version: APP_VERSION,
        uptimeSeconds: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
        checks: {
          database: {
            status: 'down',
            latencyMs,
          },
        },
      },
      {
        status: 503,
        headers: { 'Cache-Control': 'no-store, max-age=0' },
      }
    );
  }
}
