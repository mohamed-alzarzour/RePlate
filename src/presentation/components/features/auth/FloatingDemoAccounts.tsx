// Floating Demo Accounts Drawer (corner widget for Login page demos)
// To disable in production without removing code, set NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS="false"
'use client';

import { useState } from 'react';
import {
  KeyRound,
  X,
  Copy,
  Check,
  LogIn,
  Crown,
  Globe2,
  Shield,
  Store,
  Bike,
  User,
  Loader2,
} from 'lucide-react';

export const DEMO_SEED_PASSWORD = 'password123';

export interface DemoAccountPreset {
  id: string;
  roleLabel: string;
  buttonLabel: string;
  scope: string;
  email: string;
  badgeClass: string;
  icon: React.ReactNode;
}

const DEMO_ACCOUNTS: DemoAccountPreset[] = [
  {
    id: 'super-admin',
    roleLabel: 'Super Admin',
    buttonLabel: 'Log in as Super Admin',
    scope: 'Global Governance',
    email: 'admin@replate.com',
    badgeClass: 'bg-purple-100 text-purple-700 dark:bg-purple-950/70 dark:text-purple-300',
    icon: <Crown className="w-3.5 h-3.5" />,
  },
  {
    id: 'regional-admin',
    roleLabel: 'Regional Admin',
    buttonLabel: 'Log in as Regional Admin',
    scope: 'Turkey Region',
    email: 'admin.karabuk@replate.com',
    badgeClass: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300',
    icon: <Globe2 className="w-3.5 h-3.5" />,
  },
  {
    id: 'city-admin',
    roleLabel: 'City Admin',
    buttonLabel: 'Log in as City Admin',
    scope: 'Karabük City',
    email: 'admin.elif@replate.com',
    badgeClass: 'bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300',
    icon: <Shield className="w-3.5 h-3.5" />,
  },
  {
    id: 'partner',
    roleLabel: 'Partner',
    buttonLabel: 'Log in as Partner',
    scope: 'Safranbolu Sofrası',
    email: 'partner1@replate.com',
    badgeClass: 'bg-orange-100 text-orange-700 dark:bg-orange-950/70 dark:text-orange-300',
    icon: <Store className="w-3.5 h-3.5" />,
  },
  {
    id: 'courier',
    roleLabel: 'Courier',
    buttonLabel: 'Log in as Courier',
    scope: 'Karabük Fleet',
    email: 'courier1@replate.com',
    badgeClass: 'bg-teal-100 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300',
    icon: <Bike className="w-3.5 h-3.5" />,
  },
  {
    id: 'customer',
    roleLabel: 'Customer',
    buttonLabel: 'Log in as Customer',
    scope: 'Ali Yılmaz',
    email: 'ali@customer.com',
    badgeClass: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
    icon: <User className="w-3.5 h-3.5" />,
  },
];

interface FloatingDemoAccountsProps {
  onQuickLogin: (email: string, password: string) => void;
  isSigningIn?: boolean;
}

export function FloatingDemoAccounts({
  onQuickLogin,
  isSigningIn = false,
}: FloatingDemoAccountsProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);

  if (process.env.NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS === 'false') {
    return null;
  }

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Fallback ignored if clipboard is unavailable
    }
  };

  const handleSelectAccount = (account: DemoAccountPreset) => {
    setActiveId(account.id);
    onQuickLogin(account.email, DEMO_SEED_PASSWORD);
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end">
      {isOpen ? (
        <div className="w-[340px] sm:w-[370px] max-h-[82vh] flex flex-col rounded-2xl border border-gray-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-2xl overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-green-600/10 to-emerald-600/10 dark:from-green-500/15 dark:to-emerald-500/10">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-green-600 text-white flex items-center justify-center">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-bold text-gray-900 dark:text-slate-100 leading-tight">
                  Demo Accounts
                </p>
                <p className="text-[11px] text-gray-500 dark:text-slate-400">
                  1-click sign-in or copy credentials
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close demo accounts panel"
              className="p-1.5 rounded-lg text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Shared Password Bar */}
          <div className="px-4 py-2 bg-gray-50 dark:bg-slate-800/70 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="text-gray-600 dark:text-slate-300">
              Password:{' '}
              <code className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 font-mono font-semibold text-gray-900 dark:text-slate-100">
                {DEMO_SEED_PASSWORD}
              </code>
            </span>
            <button
              type="button"
              onClick={() => handleCopy('password', DEMO_SEED_PASSWORD)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md font-semibold text-green-700 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-950/50 transition-colors"
            >
              {copiedKey === 'password' ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </>
              )}
            </button>
          </div>

          {/* Account List */}
          <div className="p-3 space-y-2 overflow-y-auto">
            {DEMO_ACCOUNTS.map((account) => {
              const isRowLoading = isSigningIn && activeId === account.id;
              return (
                <div
                  key={account.id}
                  className="p-2.5 rounded-xl border border-gray-200/80 dark:border-slate-700/80 bg-gray-50/70 dark:bg-slate-800/50 hover:border-green-400 dark:hover:border-green-600 transition-colors space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${account.badgeClass}`}
                      >
                        {account.icon}
                        {account.roleLabel}
                      </span>
                      <span className="text-[11px] text-gray-500 dark:text-slate-400 truncate">
                        {account.scope}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(account.id, account.email)}
                      title={`Copy ${account.email}`}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium text-gray-500 hover:text-gray-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-gray-200/60 dark:hover:bg-slate-700 transition-colors shrink-0"
                    >
                      {copiedKey === account.id ? (
                        <Check className="w-3 h-3 text-green-600 dark:text-green-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedKey === account.id ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <code className="text-[11px] font-mono text-gray-700 dark:text-slate-300 truncate">
                      {account.email}
                    </code>
                    <button
                      type="button"
                      disabled={isSigningIn}
                      onClick={() => handleSelectAccount(account)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-green-600 hover:bg-green-700 text-white text-[11px] font-bold transition-colors disabled:opacity-50 shrink-0"
                    >
                      {isRowLoading ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <LogIn className="w-3 h-3" />
                      )}
                      {account.buttonLabel}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="group inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-slate-900 dark:bg-green-600 text-white text-xs font-bold shadow-xl border border-slate-700 dark:border-green-500 hover:bg-slate-800 dark:hover:bg-green-700 transition-all hover:scale-[1.02]"
        >
          <KeyRound className="w-4 h-4 text-green-400 dark:text-white" />
          <span>Demo Accounts</span>
        </button>
      )}
    </div>
  );
}
