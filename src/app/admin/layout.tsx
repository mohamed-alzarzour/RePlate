// Unified Server-Protected Admin Layout - Enforces ADMIN RBAC across ALL /admin/* pages
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { AdminNavShell } from './AdminNavShell';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect('/login?callbackUrl=/admin');
  }
  if (session.user.role !== 'ADMIN') {
    redirect('/?error=unauthorized');
  }

  const adminUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      adminJurisdiction: true,
      adminTier: true,
      adminScopeRegion: true,
      employeeNumber: true,
      jobTitle: true,
    },
  });

  if (!adminUser || !adminUser.isActive || adminUser.role !== 'ADMIN') {
    redirect('/?error=unauthorized');
  }

  return (
    <AdminNavShell
      adminName={adminUser.name}
      adminEmail={adminUser.email}
      adminJurisdiction={adminUser.adminJurisdiction || []}
      adminTier={adminUser.adminTier}
      adminScopeRegion={adminUser.adminScopeRegion}
      employeeNumber={adminUser.employeeNumber}
      jobTitle={adminUser.jobTitle}
    >
      {children}
    </AdminNavShell>
  );
}
