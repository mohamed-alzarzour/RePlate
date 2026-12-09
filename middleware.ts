// Edge-safe route protection & role-based access control middleware
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import NextAuth from 'next-auth';
import { authConfig } from '@/lib/auth.config';
import { evaluateRouteAccess } from '@/lib/route-access';

const { auth } = NextAuth(authConfig);

export default async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const session = await auth();
  const decision = evaluateRouteAccess({
    pathname,
    isAuthenticated: Boolean(session?.user),
    role: session?.user?.role,
  });

  if (decision.action === 'redirect') {
    return NextResponse.redirect(new URL(decision.destination, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match application page routes only; skip API routes, Next internals,
     * and static/PWA public assets. API routes enforce their own auth & rate limits.
     */
    '/((?!api|_next/static|_next/image|favicon\\.ico|manifest\\.json|firebase-messaging-sw\\.js|images|logos|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico)$).*)',
  ],
};
