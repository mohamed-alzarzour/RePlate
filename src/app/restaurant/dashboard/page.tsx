// Restaurant Management Portal - /restaurant/dashboard
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { RestaurantDashboardClient } from './RestaurantDashboardClient';

export const metadata = {
  title: 'Restaurant Dashboard - RePlate',
  description: 'Manage your restaurant on RePlate',
};

export default async function RestaurantDashboardPage() {
  const session = await auth();
  
  // Check authentication
  if (!session?.user) {
    redirect('/login?callbackUrl=/restaurant/dashboard');
  }
  
  // Check role authorization
  if (session.user.role !== 'RESTAURANT_OWNER') {
    redirect('/?error=unauthorized');
  }

  return <RestaurantDashboardClient userId={session.user.id} />;
}
