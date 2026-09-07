// Support Button Wrapper - Shows ContactSupportButton for logged-in users (client-side check)
'use client';

import { useSession } from 'next-auth/react';
import { ContactSupportButton } from '../features/support/ContactSupportButton';

export function SupportButtonWrapper() {
  const { data: session, status } = useSession();

  // Only show for logged-in users who are CUSTOMER or RESTAURANT_OWNER
  if (status === 'loading' || !session?.user) {
    return null;
  }

  // Don't show for admins (they have their own support dashboard)
  if (session.user.role === 'ADMIN') {
    return null;
  }

  return <ContactSupportButton />;
}
