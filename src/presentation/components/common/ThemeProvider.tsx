'use client';

import {
  createContext,
  useContext,
  useEffect,
  useCallback,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { Sun, Moon, Monitor } from 'lucide-react';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

const STORAGE_KEY = 'replate-theme';

interface ThemeContextValue {
  theme: ThemePreference;
  resolvedTheme: ResolvedTheme;
  setTheme: (next: ThemePreference) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'system',
  resolvedTheme: 'light',
  setTheme: () => undefined,
  toggleTheme: () => undefined,
});

const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

function subscribeTheme(callback: () => void) {
  listeners.add(callback);
  if (typeof window === 'undefined') {
    return () => {
      listeners.delete(callback);
    };
  }
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) callback();
  };
  const onMediaChange = () => callback();
  window.addEventListener('storage', onStorage);
  media.addEventListener('change', onMediaChange);
  return () => {
    listeners.delete(callback);
    window.removeEventListener('storage', onStorage);
    media.removeEventListener('change', onMediaChange);
  };
}

function readStoredTheme(): ThemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  } catch {
    // Ignore restricted storage environments
  }
  return 'system';
}

function readSystemDark(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function getThemeSnapshot(): string {
  const pref = readStoredTheme();
  const resolved: ResolvedTheme =
    pref === 'system' ? (readSystemDark() ? 'dark' : 'light') : pref;
  return `${pref}|${resolved}`;
}

function getServerSnapshot(): string {
  return 'system|light';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const snapshot = useSyncExternalStore(subscribeTheme, getThemeSnapshot, getServerSnapshot);
  const [theme, resolvedTheme] = snapshot.split('|') as [ThemePreference, ResolvedTheme];

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
  }, [resolvedTheme]);

  const setTheme = useCallback((next: ThemePreference) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage failures
    }
    notifyListeners();
  }, []);

  const toggleTheme = useCallback(() => {
    const next: ThemePreference = resolvedTheme === 'dark' ? 'light' : 'dark';
    setTheme(next);
  }, [resolvedTheme, setTheme]);

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { resolvedTheme, toggleTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`p-2 rounded-xl text-gray-600 hover:bg-gray-100 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors ${className}`}
    >
      {isDark ? (
        <Sun className="w-5 h-5 text-amber-400" />
      ) : (
        <Moon className="w-5 h-5 text-slate-600" />
      )}
    </button>
  );
}

export function ThemeSelectorCards() {
  const { theme, setTheme } = useTheme();

  const options: Array<{
    value: ThemePreference;
    label: string;
    description: string;
    icon: ReactNode;
  }> = [
    {
      value: 'light',
      label: 'Light',
      description: 'Clean bright daytime surfaces',
      icon: <Sun className="w-5 h-5 text-amber-500" />,
    },
    {
      value: 'dark',
      label: 'Dark',
      description: 'Low-glare slate theme for night',
      icon: <Moon className="w-5 h-5 text-indigo-400" />,
    },
    {
      value: 'system',
      label: 'System',
      description: 'Automatically matches your OS',
      icon: <Monitor className="w-5 h-5 text-emerald-500" />,
    },
  ];

  return (
    <div className="grid sm:grid-cols-3 gap-3">
      {options.map((opt) => {
        const active = theme === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => setTheme(opt.value)}
            className={`p-4 rounded-xl border text-left transition-all flex items-start gap-3 ${
              active
                ? 'border-green-500 bg-green-50/70 dark:bg-emerald-950/50 ring-2 ring-green-200 dark:ring-emerald-700'
                : 'border-gray-200 dark:border-slate-700 hover:border-green-300 dark:hover:border-slate-500 bg-white dark:bg-slate-900'
            }`}
          >
            <div className="p-2 rounded-lg bg-white dark:bg-slate-800 border border-gray-100 dark:border-slate-700 shrink-0">
              {opt.icon}
            </div>
            <div>
              <p className="text-sm font-bold text-gray-900 dark:text-slate-100">{opt.label}</p>
              <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">{opt.description}</p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
