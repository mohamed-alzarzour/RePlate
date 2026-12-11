import { describe, it, expect } from 'vitest';
import { evaluateRouteAccess } from '@/lib/route-access';

describe('evaluateRouteAccess', () => {
  it('allows unauthenticated users to browse public /restaurants and /restaurants/[slug]', () => {
    expect(evaluateRouteAccess({ pathname: '/restaurants', isAuthenticated: false })).toEqual({
      action: 'allow',
    });
    expect(
      evaluateRouteAccess({ pathname: '/restaurants/safranbolu-sofrasi', isAuthenticated: false })
    ).toEqual({ action: 'allow' });
  });

  it('allows CUSTOMER users to browse public /restaurants/[slug]', () => {
    expect(
      evaluateRouteAccess({
        pathname: '/restaurants/safranbolu-sofrasi',
        isAuthenticated: true,
        role: 'CUSTOMER',
      })
    ).toEqual({ action: 'allow' });
  });

  it('blocks unauthenticated users from /restaurant and /restaurant/dashboard', () => {
    expect(evaluateRouteAccess({ pathname: '/restaurant', isAuthenticated: false })).toEqual({
      action: 'redirect',
      destination: '/login?callbackUrl=%2Frestaurant',
    });
    expect(
      evaluateRouteAccess({ pathname: '/restaurant/dashboard', isAuthenticated: false })
    ).toEqual({
      action: 'redirect',
      destination: '/login?callbackUrl=%2Frestaurant%2Fdashboard',
    });
  });

  it('blocks CUSTOMER and COURIER from /restaurant/dashboard, redirects ADMIN to /admin, and allows RESTAURANT_OWNER', () => {
    expect(
      evaluateRouteAccess({
        pathname: '/restaurant/dashboard',
        isAuthenticated: true,
        role: 'CUSTOMER',
      })
    ).toEqual({ action: 'redirect', destination: '/?error=unauthorized' });

    expect(
      evaluateRouteAccess({
        pathname: '/restaurant/dashboard',
        isAuthenticated: true,
        role: 'COURIER',
      })
    ).toEqual({ action: 'redirect', destination: '/?error=unauthorized' });

    expect(
      evaluateRouteAccess({
        pathname: '/restaurant/dashboard',
        isAuthenticated: true,
        role: 'RESTAURANT_OWNER',
      })
    ).toEqual({ action: 'allow' });

    expect(
      evaluateRouteAccess({
        pathname: '/restaurant/dashboard',
        isAuthenticated: true,
        role: 'ADMIN',
      })
    ).toEqual({ action: 'redirect', destination: '/admin' });
  });

  it('restricts /admin/* strictly to ADMIN users', () => {
    expect(evaluateRouteAccess({ pathname: '/admin/marketing', isAuthenticated: false })).toEqual({
      action: 'redirect',
      destination: '/login?callbackUrl=%2Fadmin%2Fmarketing',
    });
    expect(
      evaluateRouteAccess({
        pathname: '/admin/marketing',
        isAuthenticated: true,
        role: 'RESTAURANT_OWNER',
      })
    ).toEqual({ action: 'redirect', destination: '/?error=unauthorized' });
    expect(
      evaluateRouteAccess({ pathname: '/admin/marketing', isAuthenticated: true, role: 'ADMIN' })
    ).toEqual({ action: 'allow' });
  });

  it('restricts /courier/* strictly to COURIER users and redirects ADMIN to /admin', () => {
    expect(evaluateRouteAccess({ pathname: '/courier', isAuthenticated: false })).toEqual({
      action: 'redirect',
      destination: '/login?callbackUrl=%2Fcourier',
    });
    expect(
      evaluateRouteAccess({ pathname: '/courier', isAuthenticated: true, role: 'CUSTOMER' })
    ).toEqual({ action: 'redirect', destination: '/?error=unauthorized' });
    expect(
      evaluateRouteAccess({ pathname: '/courier', isAuthenticated: true, role: 'COURIER' })
    ).toEqual({ action: 'allow' });
    expect(
      evaluateRouteAccess({ pathname: '/courier', isAuthenticated: true, role: 'ADMIN' })
    ).toEqual({ action: 'redirect', destination: '/admin' });
  });

  it('protects /profile/* and /tracking/* for authenticated users only', () => {
    expect(evaluateRouteAccess({ pathname: '/profile/orders', isAuthenticated: false })).toEqual({
      action: 'redirect',
      destination: '/login?callbackUrl=%2Fprofile%2Forders',
    });
    expect(evaluateRouteAccess({ pathname: '/tracking/ord_123', isAuthenticated: false })).toEqual({
      action: 'redirect',
      destination: '/login?callbackUrl=%2Ftracking%2Ford_123',
    });
    expect(
      evaluateRouteAccess({ pathname: '/tracking/ord_123', isAuthenticated: true, role: 'CUSTOMER' })
    ).toEqual({ action: 'allow' });
  });

  it('redirects authenticated users away from /login and /register', () => {
    expect(
      evaluateRouteAccess({ pathname: '/login', isAuthenticated: true, role: 'CUSTOMER' })
    ).toEqual({ action: 'redirect', destination: '/' });
    expect(
      evaluateRouteAccess({ pathname: '/register', isAuthenticated: true, role: 'CUSTOMER' })
    ).toEqual({ action: 'redirect', destination: '/' });
  });
});
