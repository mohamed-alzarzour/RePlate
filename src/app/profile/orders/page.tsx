// Profile Orders Page - User's past orders
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { OrderHistory } from '@/presentation/components/features/profile/OrderHistory';

export const metadata = {
  title: 'My Orders - RePlate',
  description: 'View your order history',
};

export default async function ProfileOrdersPage() {
  const session = await auth();
  
  if (!session?.user) {
    redirect('/login?callbackUrl=/profile/orders');
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="container mx-auto px-4 py-8">
        <OrderHistory />
      </div>
    </div>
  );
}
