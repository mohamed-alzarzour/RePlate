// Navbar Component with Delivery Address Switcher, Cart Badge & User Dropdown
'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Menu,
  X,
  User,
  LogOut,
  ShoppingBag,
  Settings,
  ChevronDown,
  Store,
  Shield,
  Search,
  HelpCircle,
  MapPin,
  Bike,
  Receipt,
} from 'lucide-react';
import { logoutAction } from '@/lib/actions/auth';
import type { ExtendedUser } from '@/lib/auth';
import { SearchBar } from '@/presentation/components/features/search';
import { useCartStore, useCartSync } from '@/presentation/stores/cartStore';
import { useAddressStore } from '@/presentation/stores/addressStore';
import { NotificationBell } from '@/presentation/components/common/NotificationBell';
import { ThemeToggle } from '@/presentation/components/common/ThemeProvider';
import { AddressSelectionModal } from '@/presentation/components/features/address/AddressSelectionModal';

interface NavbarProps {
  user: ExtendedUser | null;
}

const NAV_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/search', label: 'Restaurants' },
  { href: '/rescue', label: '🌙 Rescue Deals' },
];

export function Navbar({ user }: NavbarProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const { selectedAddress, syncForUser, clearAddress } = useAddressStore();

  // Isolate saved addresses across sign-out and user account switches
  useEffect(() => {
    syncForUser(user?.id ?? null);
  }, [user?.id, syncForUser]);

  // Sync cart with user session (merges guest cart on login, isolates users on switch)
  useCartSync(user?.id ?? null);

  const hasHydrated = useCartStore((state) => state._hasHydrated);
  const cartItemCount = useCartStore((state) => state.totalItems());
  const displayCartCount = hasHydrated ? cartItemCount : 0;

  // Close user menu when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getInitials = (name?: string | null) => {
    if (!name || !name.trim()) return 'U';
    return name
      .trim()
      .split(/\s+/)
      .map((n) => n[0] || '')
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case 'ADMIN':
        return 'bg-red-100 text-red-700';
      case 'RESTAURANT_OWNER':
        return 'bg-orange-100 text-orange-700';
      case 'COURIER':
        return 'bg-blue-100 text-blue-700';
      default:
        return 'bg-green-100 text-green-700';
    }
  };

  const getRoleLabel = (role: string) => {
    switch (role) {
      case 'ADMIN':
        return 'Admin';
      case 'RESTAURANT_OWNER':
        return 'Partner';
      case 'COURIER':
        return 'Courier';
      default:
        return 'Customer';
    }
  };

  const showSearchBar = !pathname.startsWith('/search');
  const addressLabel = selectedAddress
    ? selectedAddress.label === 'Current Location'
      ? selectedAddress.city || selectedAddress.street
      : `${selectedAddress.label} · ${selectedAddress.city || selectedAddress.street}`
    : 'Set Location';

  return (
    <>
      <nav className="sticky top-0 z-50 bg-white/85 backdrop-blur-lg border-b border-gray-100">
        <div className="container mx-auto px-4">
          <div className="flex items-center justify-between h-16 gap-2 sm:gap-3">
            {/* Logo + Address Switcher */}
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <Link href="/" className="flex items-center shrink-0">
                <Image
                  src="/logos/logo_RePlate.png"
                  alt="RePlate Logo"
                  width={120}
                  height={32}
                  className="h-7 sm:h-8 w-auto"
                  unoptimized
                />
              </Link>

              {/* Delivery Address Switcher Pill */}
              <button
                type="button"
                onClick={() => setAddressModalOpen(true)}
                className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-green-50 hover:bg-green-100 text-green-800 text-xs font-medium transition-colors max-w-[190px] border border-green-100"
                title="Change delivery location"
              >
                <MapPin className="w-3.5 h-3.5 text-green-600 flex-shrink-0" />
                <span className="truncate">{addressLabel}</span>
                <ChevronDown className="w-3 h-3 text-green-600 flex-shrink-0" />
              </button>
            </div>

            {/* Search Bar - Desktop */}
            {showSearchBar && (
              <div className="hidden md:block flex-1 max-w-md">
                <SearchBar />
              </div>
            )}

            {/* Desktop Navigation */}
            <div className="hidden lg:flex items-center gap-6">
              {NAV_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`text-sm font-medium transition-colors whitespace-nowrap ${
                    pathname === link.href
                      ? 'text-green-600'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  {link.label}
                </Link>
              ))}
            </div>

            {/* Right Side Actions */}
            <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
              {/* Mobile Search Trigger */}
              {showSearchBar && (
                <Link
                  href="/search"
                  aria-label="Search restaurants and dishes"
                  className="md:hidden p-1.5 sm:p-2 text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
                >
                  <Search className="w-5 h-5" />
                </Link>
              )}

              {/* Top-Level Cart Icon + Live Badge (Guests & Logged-In Users) */}
              <Link
                href="/cart"
                aria-label={`Shopping basket (${displayCartCount} items)`}
                className={`relative flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 sm:py-2 rounded-xl transition-colors ${
                  pathname === '/cart'
                    ? 'bg-green-100 text-green-700'
                    : 'text-gray-700 hover:bg-gray-100'
                }`}
              >
                <ShoppingBag className="w-5 h-5" />
                <span className="hidden xl:inline text-sm font-medium">Basket</span>
                {displayCartCount > 0 && (
                  <span className="min-w-[20px] h-5 px-1.5 bg-green-600 text-white text-xs font-bold rounded-full flex items-center justify-center">
                    {displayCartCount > 99 ? '99+' : displayCartCount}
                  </span>
                )}
              </Link>

              {/* Dark / Light Mode Toggle */}
              <ThemeToggle />

              {user && <NotificationBell />}

              {user ? (
                /* User Menu */
                <div className="relative" ref={userMenuRef}>
                  <button
                    type="button"
                    onClick={() => setUserMenuOpen(!userMenuOpen)}
                    aria-label="Open account menu"
                    className="flex items-center gap-2 p-1 rounded-full hover:bg-gray-100 transition-colors"
                  >
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-green-400 to-emerald-600 flex items-center justify-center text-white font-semibold text-sm overflow-hidden">
                      {user.image ? (
                        <Image
                          src={user.image}
                          alt={user.name || 'User avatar'}
                          width={36}
                          height={36}
                          className="w-full h-full rounded-full object-cover"
                          unoptimized
                        />
                      ) : (
                        getInitials(user.name)
                      )}
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-gray-500 transition-transform hidden sm:block ${
                        userMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {/* Dropdown Menu */}
                  <AnimatePresence>
                    {userMenuOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 10 }}
                        className="absolute right-0 mt-2 w-64 bg-white rounded-xl shadow-xl border border-gray-100 overflow-hidden"
                      >
                        {/* User Info */}
                        <div className="p-4 border-b border-gray-100 bg-gray-50">
                          <p className="font-semibold text-gray-900 truncate">
                            {user.name || 'RePlate User'}
                          </p>
                          <p className="text-sm text-gray-500 truncate">{user.email}</p>
                          <div
                            className={`inline-flex items-center gap-1 mt-2 px-2 py-0.5 rounded-full text-xs font-medium ${getRoleBadgeColor(
                              user.role
                            )}`}
                          >
                            {user.role === 'ADMIN' && <Shield className="w-3 h-3" />}
                            {user.role === 'RESTAURANT_OWNER' && <Store className="w-3 h-3" />}
                            {user.role === 'COURIER' && <Bike className="w-3 h-3" />}
                            {getRoleLabel(user.role)}
                          </div>
                        </div>

                        {/* Menu Items */}
                        <div className="py-2">
                          <Link
                            href="/profile"
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                          >
                            <User className="w-4 h-4" />
                            My Profile
                          </Link>
                          <Link
                            href="/cart"
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                          >
                            <ShoppingBag className="w-4 h-4" />
                            My Basket
                            {displayCartCount > 0 && (
                              <span className="ml-auto px-2 py-0.5 bg-green-100 text-green-700 text-xs rounded-full font-medium">
                                {displayCartCount}
                              </span>
                            )}
                          </Link>
                          <Link
                            href="/profile/orders"
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                          >
                            <Receipt className="w-4 h-4" />
                            My Orders
                          </Link>

                          {user.role === 'RESTAURANT_OWNER' && (
                            <Link
                              href="/restaurant/dashboard"
                              onClick={() => setUserMenuOpen(false)}
                              className="flex items-center gap-3 px-4 py-2 text-sm text-orange-600 hover:bg-orange-50 transition-colors"
                            >
                              <Store className="w-4 h-4" />
                              Partner Dashboard
                            </Link>
                          )}

                          {user.role === 'COURIER' && (
                            <Link
                              href="/courier"
                              onClick={() => setUserMenuOpen(false)}
                              className="flex items-center gap-3 px-4 py-2 text-sm text-blue-600 hover:bg-blue-50 transition-colors"
                            >
                              <Bike className="w-4 h-4" />
                              Courier Portal
                            </Link>
                          )}

                          {user.role === 'ADMIN' && (
                            <Link
                              href="/admin"
                              onClick={() => setUserMenuOpen(false)}
                              className="flex items-center gap-3 px-4 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors"
                            >
                              <Shield className="w-4 h-4" />
                              Admin Panel
                            </Link>
                          )}

                          <Link
                            href="/profile/settings"
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                          >
                            <Settings className="w-4 h-4" />
                            Settings
                          </Link>
                          <Link
                            href="/profile/support"
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                          >
                            <HelpCircle className="w-4 h-4" />
                            Support
                          </Link>
                        </div>

                        {/* Logout */}
                        <div className="border-t border-gray-100 py-2">
                          <form
                            action={async () => {
                              clearAddress();
                              await logoutAction();
                            }}
                          >
                            <button
                              type="submit"
                              className="flex items-center gap-3 px-4 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors w-full"
                            >
                              <LogOut className="w-4 h-4" />
                              Sign Out
                            </button>
                          </form>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ) : (
                /* Login/Register Buttons */
                <div className="flex items-center gap-1.5 sm:gap-3">
                  <Link
                    href="/login"
                    className="px-2.5 py-1.5 sm:px-0 sm:py-0 rounded-lg bg-green-600 text-white sm:bg-transparent sm:text-gray-600 sm:hover:text-gray-900 text-xs sm:text-sm font-semibold sm:font-medium transition-colors whitespace-nowrap"
                  >
                    Sign In
                  </Link>
                  <Link
                    href="/register"
                    className="hidden sm:inline-flex px-3.5 py-2 bg-gradient-to-r from-green-500 to-emerald-600 text-white text-sm font-medium rounded-xl hover:from-green-600 hover:to-emerald-700 transition-all whitespace-nowrap"
                  >
                    Get Started
                  </Link>
                </div>
              )}

              {/* Tablet & Mobile Menu Button (matches lg:flex desktop nav — closes 768-1023px gap) */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                aria-label="Toggle navigation menu"
                className="lg:hidden p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                {mobileMenuOpen ? (
                  <X className="w-5 h-5 text-gray-600" />
                ) : (
                  <Menu className="w-5 h-5 text-gray-600" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Tablet & Mobile Menu */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="lg:hidden border-t border-gray-100 bg-white overflow-hidden"
            >
              <div className="container mx-auto px-4 py-4 space-y-2">
                {/* Mobile Address Selector */}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setAddressModalOpen(true);
                  }}
                  className="w-full sm:hidden flex items-center gap-2 px-4 py-2.5 rounded-xl bg-green-50 text-green-800 text-sm font-medium"
                >
                  <MapPin className="w-4 h-4 text-green-600" />
                  <span className="truncate">{addressLabel}</span>
                  <span className="ml-auto text-xs text-green-600 underline">Change</span>
                </button>

                {NAV_LINKS.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`block px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      pathname === link.href
                        ? 'bg-green-50 text-green-600'
                        : 'text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    {link.label}
                  </Link>
                ))}

                {!user && (
                  <div className="pt-2 border-t border-gray-100 flex sm:hidden gap-2">
                    <Link
                      href="/login"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex-1 text-center px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                    >
                      Sign In
                    </Link>
                    <Link
                      href="/register"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex-1 text-center px-4 py-2.5 rounded-xl bg-gradient-to-r from-green-500 to-emerald-600 text-white text-sm font-semibold"
                    >
                      Get Started
                    </Link>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </nav>

      <AddressSelectionModal
        isOpen={addressModalOpen}
        onClose={() => setAddressModalOpen(false)}
      />
    </>
  );
}
