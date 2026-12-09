// Admin Audit Logs Page
import { Suspense } from 'react';
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { AuditLogsViewer } from './AuditLogsViewer';

export default async function AdminLogsPage() {
  const session = await auth();

  if (!session?.user || session.user.role !== 'ADMIN') {
    redirect('/');
  }

  return (
    <Suspense
      fallback={
        <div className="p-12 flex justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
        </div>
      }
    >
      <AuditLogsViewer />
    </Suspense>
  );
}
