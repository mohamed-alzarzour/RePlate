// Server-side Auth Guard for all /profile/* routes
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';

export default async function ProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect('/login?callbackUrl=%2Fprofile');
  }

  return <>{children}</>;
}
