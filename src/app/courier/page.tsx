// Courier Live Delivery Portal - Server-Protected Entry (/courier)
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { CourierPortalClient } from './CourierPortalClient';

export const metadata = {
  title: 'Courier Portal | RePlate',
  description: 'Accept nearby deliveries, broadcast live GPS, and complete orders on RePlate.',
};

export default async function CourierPortalPage() {
  const session = await auth();
  if (!session?.user) {
    redirect('/login?callbackUrl=/courier');
  }

  if (session.user.role !== 'COURIER' && session.user.role !== 'ADMIN') {
    redirect('/?error=unauthorized');
  }

  return (
    <CourierPortalClient
      courierName={session.user.name || 'Courier'}
      courierEmail={session.user.email || ''}
    />
  );
}
