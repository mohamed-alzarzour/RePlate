// Middleware for route protection and role-based access control
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { auth } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit'; // New rate limit utility

// Routes that require authentication
const protectedRoutes = ['/profile', '/orders'];

// Role-based route prefixes
const restaurantRoutes = ['/restaurant'];
const adminRoutes = ['/admin'];

export default async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // -----------------------------------------------------------------------------
  // 1. Rate Limiting (Login/Register & Auth API)
  // -----------------------------------------------------------------------------
  if (pathname === '/login' || pathname === '/register' || pathname.startsWith('/api/auth')) {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
    const isAllowed = rateLimit(ip, 10, 60000); // 10 requests per minute
    
    if (!isAllowed) {
      return new NextResponse('Too Many Requests', { status: 429 });
    }
  }

  // -----------------------------------------------------------------------------
  // 2. Auth Protection
  // -----------------------------------------------------------------------------
  
  // Get session
  const session = await auth();
  const isAuthenticated = !!session?.user;
  const userRole = session?.user?.role;

  // Auth pages - redirect to home if already logged in
  if (pathname === '/login' || pathname === '/register') {
    if (isAuthenticated) {
      return NextResponse.redirect(new URL('/', request.url));
    }
    return NextResponse.next();
  }

  // Check if route requires authentication
  const protectedRoutes = ['/profile', '/orders']; // Defined inline or reused
  const requiresAuth = protectedRoutes.some(route => pathname.startsWith(route));
  if (requiresAuth && !isAuthenticated) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('callbackUrl', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Check restaurant routes - require RESTAURANT_OWNER role
  const isRestaurantRoute = restaurantRoutes.some(route => pathname.startsWith(route));
  if (isRestaurantRoute) {
    if (!isAuthenticated) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('callbackUrl', pathname);
      return NextResponse.redirect(loginUrl);
    }
    
    if (userRole !== 'RESTAURANT_OWNER' && userRole !== 'ADMIN') {
      // Redirect to home with unauthorized message
      const homeUrl = new URL('/', request.url);
      homeUrl.searchParams.set('error', 'unauthorized');
      return NextResponse.redirect(homeUrl);
    }
  }

  // Check admin routes - require ADMIN role
  const isAdminRoute = adminRoutes.some(route => pathname.startsWith(route));
  if (isAdminRoute) {
    if (!isAuthenticated) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('callbackUrl', pathname);
      return NextResponse.redirect(loginUrl);
    }
    
    if (userRole !== 'ADMIN') {
      // Redirect to home with unauthorized message
      const homeUrl = new URL('/', request.url);
      homeUrl.searchParams.set('error', 'unauthorized');
      return NextResponse.redirect(homeUrl);
    }
  }

  return NextResponse.next();
}

// Configure which routes the middleware runs on
export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - images (public images)
     */
    '/((?!api|_next/static|_next/image|favicon.ico|images).*)',
  ],
};
