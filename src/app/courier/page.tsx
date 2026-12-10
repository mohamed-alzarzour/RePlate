// Courier Live Delivery Portal - Server-Protected Entry (/courier)
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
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
    // If recently approved/reinstated in DB while JWT still carries CUSTOMER, auto-refresh session via ?activate=1
    const dbUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: true, isActive: true },
    });
    if (dbUser?.isActive && dbUser.role === 'COURIER') {
      redirect('/profile/become-courier?activate=1');
    }
    redirect('/?error=unauthorized');
  }

  return (
    <CourierPortalClient
      courierName={session.user.name || 'Courier'}
      courierEmail={session.user.email || ''}
    />
  );
}
