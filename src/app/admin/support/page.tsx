// Admin Support Hub Page - Server-hydrated with Admin Tier & Scope
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { resolveAdminTier } from '@/lib/admin-hierarchy';
import { SupportDashboard } from './SupportDashboard';

export default async function AdminSupportPage() {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== 'ADMIN') {
    redirect('/');
  }

  const admin = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      role: true,
      isActive: true,
      adminTier: true,
      adminScopeRegion: true,
      adminJurisdiction: true,
    },
  });

  if (!admin || !admin.isActive || admin.role !== 'ADMIN') {
    redirect('/');
  }

  const effectiveTier = resolveAdminTier({
    adminTier: admin.adminTier,
    adminJurisdiction: admin.adminJurisdiction,
    adminScopeRegion: admin.adminScopeRegion,
  });

  return (
    <Suspense fallback={<div className="p-8 text-center text-gray-500">Loading support hub...</div>}>
      <SupportDashboard
        userId={admin.id}
        adminTier={effectiveTier}
        adminScopeRegion={admin.adminScopeRegion}
        directCities={admin.adminJurisdiction || []}
      />
    </Suspense>
  );
}
