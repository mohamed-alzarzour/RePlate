// Admin Audit Logs Page
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { AuditLogsViewer } from './AuditLogsViewer';

export default async function AdminLogsPage() {
  const session = await auth();
  
  if (!session?.user || session.user.role !== 'ADMIN') {
    redirect('/');
  }

  return <AuditLogsViewer />;
}
