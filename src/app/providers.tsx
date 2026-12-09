// Client-side providers wrapper
'use client';

import { SessionProvider } from 'next-auth/react';
import type { Session } from 'next-auth';
import { ReactNode } from 'react';

interface ProvidersProps {
  children: ReactNode;
  session: Session | null;
}

export function Providers({ children, session }: ProvidersProps) {
  return (
    <SessionProvider
      key={session?.user?.id ?? 'guest'}
      session={session}
      refetchOnWindowFocus
    >
      {children}
    </SessionProvider>
  );
}
