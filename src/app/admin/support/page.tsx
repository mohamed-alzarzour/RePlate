// Admin Support Page - Wrapped in Suspense for ?ticket= deep links
import { Suspense } from 'react';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { SupportDashboard } from './SupportDashboard';

export default async function AdminSupportPage() {
  const session = await auth();
  if (!session?.user || session.user.role !== 'ADMIN') {
    redirect('/');
  }

  return (
    <Suspense fallback={<div className="p-8 text-center text-gray-500">Loading support desk...</div>}>
      <SupportDashboard userId={session.user.id} userRole={session.user.role} />
    </Suspense>
  );
}
