// Admin Support Page - List and manage support tickets
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { SupportDashboard } from './SupportDashboard';

export default async function AdminSupportPage() {
  const session = await auth();
  
  if (!session?.user || session.user.role !== 'ADMIN') {
    redirect('/');
  }

  return <SupportDashboard userId={session.user.id} userRole={session.user.role} />;
}
