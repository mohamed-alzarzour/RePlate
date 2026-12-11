export type AppRole = 'CUSTOMER' | 'RESTAURANT_OWNER' | 'COURIER' | 'ADMIN';

export interface RouteAccessInput {
  pathname: string;
  isAuthenticated: boolean;
  role?: AppRole | string | null;
}

export type RouteAccessDecision =
  | { action: 'allow' }
  | { action: 'redirect'; destination: string };

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function loginRedirect(pathname: string): RouteAccessDecision {
  return {
    action: 'redirect',
    destination: `/login?callbackUrl=${encodeURIComponent(pathname)}`,
  };
}

export function evaluateRouteAccess({
  pathname,
  isAuthenticated,
  role,
}: RouteAccessInput): RouteAccessDecision {
  // Auth pages: redirect authenticated users home
  if (pathname === '/login' || pathname === '/register') {
    if (isAuthenticated) {
      return { action: 'redirect', destination: '/' };
    }
    return { action: 'allow' };
  }

  // Partner portal (/restaurant and /restaurant/*, NEVER public /restaurants or /restaurants/*)
  if (matchesPrefix(pathname, '/restaurant')) {
    if (!isAuthenticated) {
      return loginRedirect(pathname);
    }
    if (role === 'ADMIN') {
      return { action: 'redirect', destination: '/admin' };
    }
    if (role !== 'RESTAURANT_OWNER') {
      return { action: 'redirect', destination: '/?error=unauthorized' };
    }
    return { action: 'allow' };
  }

  // Admin portal (/admin and /admin/*)
  if (matchesPrefix(pathname, '/admin')) {
    if (!isAuthenticated) {
      return loginRedirect(pathname);
    }
    if (role !== 'ADMIN') {
      return { action: 'redirect', destination: '/?error=unauthorized' };
    }
    return { action: 'allow' };
  }

  // Courier portal (/courier and /courier/*)
  if (matchesPrefix(pathname, '/courier')) {
    if (!isAuthenticated) {
      return loginRedirect(pathname);
    }
    if (role === 'ADMIN') {
      return { action: 'redirect', destination: '/admin' };
    }
    if (role !== 'COURIER') {
      return { action: 'redirect', destination: '/?error=unauthorized' };
    }
    return { action: 'allow' };
  }

  // General authenticated routes (/profile/*, /tracking/*)
  if (matchesPrefix(pathname, '/profile') || matchesPrefix(pathname, '/tracking')) {
    if (!isAuthenticated) {
      return loginRedirect(pathname);
    }
    return { action: 'allow' };
  }

  return { action: 'allow' };
}
