// Administrator Dashboard
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import AdminDashboard from './AdminDashboard';

export const metadata = {
  title: 'Admin Dashboard - RePlate',
  description: 'Administrator control panel',
};

export default async function AdminPage() {
  const session = await auth();
  
  // Check if user is authenticated and is an admin
  if (!session?.user) {
    redirect('/login?callbackUrl=/admin');
  }
  
  if (session.user.role !== 'ADMIN') {
    redirect('/?error=unauthorized');
  }

  return <AdminDashboard />;
}
