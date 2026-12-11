'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Shield,
  LayoutDashboard,
  FileDiff,
  Tag,
  MessageSquare,
  UserCog,
  ScrollText,
  Globe,
  MapPin,
  Crown,
  Bike,
  Users,
  Store,
  ShoppingBag,
  Truck,
  Settings,
} from 'lucide-react';
import { resolveAdminTier } from '@/lib/admin-hierarchy';

interface AdminNavShellProps {
  adminName: string;
  adminEmail: string;
  adminJurisdiction: string[];
  adminTier?: string | null;
  adminScopeRegion?: string | null;
  employeeNumber?: string | null;
  jobTitle?: string | null;
  children: React.ReactNode;
}

export function AdminNavShell({
  adminName,
  adminEmail,
  adminJurisdiction,
  adminTier,
  adminScopeRegion,
  employeeNumber,
  jobTitle,
  children,
}: AdminNavShellProps) {
  const pathname = usePathname();
  const effectiveTier = resolveAdminTier({
    adminTier,
    adminJurisdiction,
    adminScopeRegion,
  });
  const isGlobal = effectiveTier === 'GLOBAL';
  const isRegion = effectiveTier === 'REGION';

  const navItems = isGlobal
    ? [
        { href: '/admin', label: 'Overview', icon: LayoutDashboard, exact: true },
        { href: '/admin/users/admins', label: 'Admins', icon: UserCog, exact: false },
        { href: '/admin/support', label: 'Support', icon: MessageSquare, exact: false },
        { href: '/admin/users', label: 'Users', icon: Users, exact: true },
        { href: '/admin/restaurants', label: 'Restaurants', icon: Store, exact: false },
        { href: '/admin/orders', label: 'Orders', icon: ShoppingBag, exact: false },
        { href: '/admin/couriers', label: 'Couriers', icon: Bike, exact: false },
        { href: '/admin/pricing', label: 'Pricing', icon: Truck, exact: false },
        { href: '/admin/logs', label: 'Logs', icon: ScrollText, exact: false },
        { href: '/admin/settings', label: 'Settings', icon: Settings, exact: false },
      ]
    : [
        { href: '/admin', label: 'Overview', icon: LayoutDashboard, exact: true },
        { href: '/admin/restaurants', label: 'Restaurants', icon: Store, exact: false },
        { href: '/admin/requests', label: 'Requests', icon: FileDiff, exact: false },
        { href: '/admin/users', label: 'Users', icon: Users, exact: true },
        { href: '/admin/orders', label: 'Orders', icon: ShoppingBag, exact: false },
        { href: '/admin/couriers', label: 'Couriers', icon: Bike, exact: false },
        { href: '/admin/pricing', label: 'Pricing', icon: Truck, exact: false },
        { href: '/admin/marketing', label: 'Marketing', icon: Tag, exact: false },
        { href: '/admin/support', label: 'Support', icon: MessageSquare, exact: false },
        ...(isRegion
          ? [{ href: '/admin/users/admins', label: 'Team', icon: UserCog, exact: false }]
          : []),
        { href: '/admin/logs', label: 'Logs', icon: ScrollText, exact: false },
      ];

  return (
    <div className="min-h-screen bg-gray-100">
      <div className="bg-white border-b border-gray-200 sticky top-16 z-40">
        <div className="container mx-auto px-4">
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  isGlobal
                    ? 'bg-gradient-to-br from-purple-600 to-indigo-600'
                    : isRegion
                      ? 'bg-gradient-to-br from-indigo-500 to-blue-600'
                      : 'bg-gradient-to-br from-red-500 to-orange-500'
                }`}
              >
                {isGlobal ? (
                  <Crown className="w-5 h-5 text-white" />
                ) : (
                  <Shield className="w-5 h-5 text-white" />
                )}
              </div>
              <div>
                <h1 className="text-base font-bold text-gray-900">
                  {isGlobal ? 'RePlate Global Governance Center' : 'RePlate Admin Command Center'}
                </h1>
                <p className="text-xs text-gray-500">
                  Signed in as <span className="font-medium text-gray-700">{adminName}</span> (
                  {adminEmail})
                  {employeeNumber && (
                    <span className="ml-1.5 px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded font-mono text-[11px]">
                      {employeeNumber}
                    </span>
                  )}
                  {jobTitle && <span className="ml-1.5 text-gray-400">· {jobTitle}</span>}
                </p>
              </div>
            </div>

            {/* 3-Tier Pyramid Scope Badge */}
            <div className="flex flex-wrap items-center gap-1.5">
              {isGlobal ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-purple-50 text-purple-700 border border-purple-200 rounded-full text-xs font-semibold">
                  <Globe className="w-3.5 h-3.5" />
                  Super Admin · Global Governance (Oversight Only)
                </span>
              ) : isRegion ? (
                <>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-full text-xs font-semibold">
                    <Globe className="w-3.5 h-3.5" />
                    Normal Admin · Region Access{adminScopeRegion ? ` (${adminScopeRegion})` : ''}
                  </span>
                  {adminJurisdiction.length > 0 ? (
                    <>
                      <span className="text-[11px] font-medium text-gray-400">Direct:</span>
                      {adminJurisdiction.slice(0, 4).map((city) => (
                        <span
                          key={city}
                          className="px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-full text-xs font-medium"
                        >
                          {city}
                        </span>
                      ))}
                      {adminJurisdiction.length > 4 && (
                        <span className="text-xs text-gray-500 font-medium">
                          +{adminJurisdiction.length - 4} more
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full text-[11px] font-medium">
                      All Region Cities
                    </span>
                  )}
                </>
              ) : (
                <>
                  <span className="text-xs font-medium text-gray-500 inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-red-500" />
                    Normal Admin · City Access:
                  </span>
                  {adminJurisdiction.map((city) => (
                    <span
                      key={city}
                      className="px-2.5 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-full text-xs font-semibold"
                    >
                      {city}
                    </span>
                  ))}
                </>
              )}
            </div>
          </div>

          <nav
            className="flex flex-wrap lg:flex-nowrap items-center gap-0.5 -mb-px"
            aria-label="Admin sections"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = item.exact
                ? pathname === item.href
                : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.label}
                  className={`flex items-center gap-1.5 px-2.5 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                    isActive
                      ? isGlobal
                        ? 'border-purple-600 text-purple-700'
                        : 'border-red-500 text-red-600'
                      : 'border-transparent text-gray-500 hover:text-gray-800 hover:border-gray-300'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      <div>{children}</div>
    </div>
  );
}
