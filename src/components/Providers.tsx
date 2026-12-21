'use client';

import * as React from 'react';
import { ThemeProvider, useTheme } from 'next-themes';
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { ToastProvider } from '@/components/ui/Toast';
import { apiFetch } from '@/lib/clientApi';
import { getDictionary, type Dictionary, type Language } from '@/lib/i18n';
import { todayBs, type BsDate, type BsYearMonth } from '@/lib/bsDate';
import type { CurrencySymbol, NumeralSystem } from '@/lib/money';

export interface ClientPreferences {
  theme: 'light' | 'dark' | 'system';
  language: Language;
  numerals: NumeralSystem;
  currencySymbol: CurrencySymbol;
  weekStart: 'sunday' | 'monday' | 'saturday';
  monthStartView: 'daily' | 'cumulative';
  hideAmounts: boolean;
}

export interface ClientAccount {
  _id: string;
  name: string;
  type: 'cash' | 'bank' | 'wallet' | 'other';
  openingBalance: number;
  color: string;
  sortOrder: number;
  archived: boolean;
  incomeTotal: number;
  expenseTotal: number;
  transfersIn: number;
  transfersOut: number;
  balance: number;
}

export interface ClientCategory {
  _id: string;
  name: string;
  nameNe: string;
  type: 'expense';
  color: string;
  icon: string;
  sortOrder: number;
  archived: boolean;
}

export interface BootstrapData {
  todayBs: BsDate;
  selectedMonth: BsYearMonth;
  incomeSync: { created: number; skipped: number; existing: number };
  user: {
    id: string;
    name: string;
    email: string;
    preferences: ClientPreferences;
    onboardingDismissed: boolean;
  };
  accounts: ClientAccount[];
  categories: ClientCategory[];
  onboardingStatus: {
    hasAccount: boolean;
    hasIncomeSource: boolean;
    hasCategory: boolean;
    hasBudget: boolean;
  };
}

const DEFAULT_PREFS: ClientPreferences = {
  theme: 'system',
  language: 'en',
  numerals: 'latin',
  currencySymbol: 'Rs.',
  weekStart: 'sunday',
  monthStartView: 'daily',
  hideAmounts: false,
};

interface AppContextValue {
  prefs: ClientPreferences;
  t: Dictionary;
  today: BsDate;
  bootstrap: BootstrapData | null;
  isLoadingBootstrap: boolean;
  setLocalPrefs: (patch: Partial<ClientPreferences>) => void;
  refreshBootstrap: () => Promise<void>;
  getCategoryLabel: (cat: { name: string; nameNe?: string } | undefined | null) => string;
}

const AppContext = React.createContext<AppContextValue | null>(null);

function AppContextInner({ children }: { children: React.ReactNode }) {
  const { setTheme, resolvedTheme } = useTheme();
  const queryClient = useQueryClient();
  const [localPrefs, setLocalPrefsState] = React.useState<ClientPreferences>(DEFAULT_PREFS);
  const initialToday = React.useMemo(() => todayBs(), []);

  React.useEffect(() => {
    const color = resolvedTheme === 'dark' ? '#0c1211' : '#f8faf9';
    document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => { meta.content = color; });
  }, [resolvedTheme]);

  // Only fetch bootstrap when not on auth pages (handled safely via pathname check)
  const [pathname, setPathname] = React.useState('');
  React.useEffect(() => {
    setPathname(window.location.pathname);
  }, []);

  const isAuthPage = pathname === '/login' || pathname === '/register';

  const { data: bootstrap, isLoading } = useQuery<BootstrapData>({
    queryKey: ['bootstrap'],
    queryFn: () =>
      apiFetch<BootstrapData>(
        `/api/bootstrap?y=${initialToday.y}&m=${initialToday.m}`
      ),
    enabled: pathname !== '' && !isAuthPage,
    staleTime: 30_000,
    retry: 1,
  });

  React.useEffect(() => {
    if (bootstrap?.user?.preferences) {
      setLocalPrefsState({ ...DEFAULT_PREFS, ...bootstrap.user.preferences });
      setTheme(bootstrap.user.preferences.theme);
    }
  }, [bootstrap?.user?.preferences, setTheme]);

  const setLocalPrefs = React.useCallback(
    (patch: Partial<ClientPreferences>) => {
      setLocalPrefsState((prev) => {
        const next = { ...prev, ...patch };
        if (patch.theme) setTheme(patch.theme);
        return next;
      });
    },
    [setTheme]
  );

  const refreshBootstrap = React.useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['bootstrap'] });
  }, [queryClient]);

  const t = React.useMemo(() => getDictionary(localPrefs.language), [localPrefs.language]);

  const getCategoryLabel = React.useCallback(
    (cat: { name: string; nameNe?: string } | undefined | null) => {
      if (!cat) return '';
      if (localPrefs.language === 'ne' && cat.nameNe?.trim()) {
        return cat.nameNe;
      }
      return cat.name;
    },
    [localPrefs.language]
  );

  return (
    <AppContext.Provider
      value={{
        prefs: localPrefs,
        t,
        today: bootstrap?.todayBs ?? initialToday,
        bootstrap: bootstrap ?? null,
        isLoadingBootstrap: isLoading,
        setLocalPrefs,
        refreshBootstrap,
        getCategoryLabel,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = React.useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within Providers');
  return ctx;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      })
  );

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <AppContextInner>{children}</AppContextInner>
        </ToastProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
