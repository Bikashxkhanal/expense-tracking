'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import {
  LayoutDashboard,
  ArrowLeftRight,
  Tags,
  TrendingUp,
  Wallet,
  Settings,
  Plus,
  LogOut,
  Sun,
  Moon,
  Menu,
  X,
} from 'lucide-react';
import { useApp } from '@/components/Providers';
import { QuickAddSheet } from '@/components/QuickAddSheet';
import { OnboardingWizard } from '@/components/OnboardingWizard';
import { Button } from '@/components/ui/Button';
import { apiFetch } from '@/lib/clientApi';
import { cn } from '@/lib/utils';
import { useQueryClient } from '@tanstack/react-query';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t, bootstrap, prefs, setLocalPrefs } = useApp();
  const { resolvedTheme } = useTheme();
  const [themeReady, setThemeReady] = React.useState(false);
  const [quickAddOpen, setQuickAddOpen] = React.useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [onboardingOpen, setOnboardingOpen] = React.useState(false);

  React.useEffect(() => {
    setThemeReady(true);
  }, []);

  React.useEffect(() => {
    if (!bootstrap) return;
    const { hasAccount, hasCategory } = bootstrap.onboardingStatus;
    if (!bootstrap.user.onboardingDismissed && !hasAccount && !hasCategory) {
      setOnboardingOpen(true);
    }
  }, [bootstrap]);

  const navItems = [
    { href: '/dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { href: '/transactions', label: t.nav.transactions, icon: ArrowLeftRight },
    { href: '/categories', label: t.nav.categories, icon: Tags },
    { href: '/income', label: t.nav.income, icon: TrendingUp },
    { href: '/accounts', label: t.nav.accounts, icon: Wallet },
    { href: '/settings', label: t.nav.settings, icon: Settings },
  ];

  const handleLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    queryClient.clear();
    router.push('/login');
  };

  const toggleTheme = async () => {
    const next = resolvedTheme === 'dark' ? 'light' : 'dark';
    setLocalPrefs({ theme: next });
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ preferences: { theme: next } }),
      });
    } catch {
      // non-fatal
    }
  };

  // Keep server HTML and the first client render identical. next-themes only
  // knows the resolved system/user theme after hydration.
  const ThemeIcon = themeReady && resolvedTheme === 'dark' ? Sun : Moon;

  const toggleLanguage = async () => {
    const next = prefs.language === 'en' ? 'ne' : 'en';
    setLocalPrefs({ language: next });
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ preferences: { language: next } }),
      });
    } catch {
      // non-fatal
    }
  };

  return (
    <div className="min-h-screen bg-background text-text flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 border-r border-border bg-surface">
        <div className="flex h-16 items-center gap-2.5 px-5 border-b border-border">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent text-accent-foreground text-sm font-bold">
            रू
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-text">{t.app.name}</p>
            <p className="truncate text-[11px] text-muted">BS · NPR</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3 overflow-y-auto" aria-label="Main">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors min-h-[42px]',
                  active
                    ? 'bg-accent-soft text-accent'
                    : 'text-muted hover:bg-surface-elevated hover:text-text'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-border space-y-2">
          <Button
            onClick={() => setQuickAddOpen(true)}
            className="w-full"
          >
            <Plus className="h-4 w-4" />
            {t.transactions.addTransaction}
          </Button>
          <div className="flex items-center justify-between gap-1 pt-1">
            <button
              type="button"
              onClick={toggleLanguage}
              className="flex-1 rounded-lg px-2 py-2 text-xs font-medium text-muted hover:bg-surface-elevated hover:text-text"
            >
              {prefs.language === 'en' ? 'नेपाली' : 'EN'}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-surface-elevated hover:text-text"
            >
              <ThemeIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              aria-label={t.nav.logout}
              title={t.nav.logout}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-danger-soft hover:text-danger"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
          {bootstrap?.user && (
            <p className="truncate px-2 text-[11px] text-muted">{bootstrap.user.email}</p>
          )}
        </div>
      </aside>

      {/* Main area */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        {/* Mobile header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-surface/95 backdrop-blur px-4 lg:hidden">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-accent-foreground text-xs font-bold">
              रू
            </div>
            <span className="text-sm font-semibold text-text">{t.app.name}</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleLanguage}
              className="rounded-lg px-2 py-1.5 text-xs font-medium text-muted hover:bg-surface-elevated"
            >
              {prefs.language === 'en' ? 'ने' : 'EN'}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-surface-elevated"
            >
              <ThemeIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label={t.nav.menu}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-surface-elevated"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </header>

        {/* Mobile slide-down nav */}
        {mobileMenuOpen && (
          <div className="fixed inset-x-0 top-14 z-40 border-b border-border bg-surface p-3 shadow-lg lg:hidden">
            <nav className="grid grid-cols-2 gap-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      'flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium min-h-[44px]',
                      active
                        ? 'bg-accent-soft text-accent'
                        : 'text-muted hover:bg-surface-elevated hover:text-text'
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="mt-2 pt-2 border-t border-border flex items-center justify-between">
              <span className="text-xs text-muted truncate">{bootstrap?.user?.email}</span>
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-danger hover:bg-danger-soft"
              >
                <LogOut className="h-3.5 w-3.5" />
                {t.nav.logout}
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-5 pb-28 sm:px-6 lg:py-7 lg:pb-12 min-w-0">
          {children}
        </main>
      </div>

      {/* Mobile bottom navigation bar */}
      <nav
        aria-label="Mobile"
        className="fixed inset-x-0 bottom-0 z-30 flex h-16 items-center justify-around border-t border-border bg-surface/95 backdrop-blur px-2 lg:hidden"
      >
        <Link
          href="/dashboard"
          className={cn(
            'flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[10px] font-medium min-w-[56px]',
            pathname === '/dashboard' ? 'text-accent' : 'text-muted'
          )}
        >
          <LayoutDashboard className="h-5 w-5" />
          <span>{t.nav.dashboard}</span>
        </Link>
        <Link
          href="/transactions"
          className={cn(
            'flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[10px] font-medium min-w-[56px]',
            pathname === '/transactions' ? 'text-accent' : 'text-muted'
          )}
        >
          <ArrowLeftRight className="h-5 w-5" />
          <span>{t.nav.transactions}</span>
        </Link>
        <button
          type="button"
          onClick={() => setQuickAddOpen(true)}
          aria-label={t.transactions.addTransaction}
          className="flex h-12 w-12 -mt-5 items-center justify-center rounded-full bg-accent text-accent-foreground shadow-lg hover:bg-accent-hover"
        >
          <Plus className="h-6 w-6" />
        </button>
        <Link
          href="/categories"
          className={cn(
            'flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[10px] font-medium min-w-[56px]',
            pathname === '/categories' ? 'text-accent' : 'text-muted'
          )}
        >
          <Tags className="h-5 w-5" />
          <span className="truncate max-w-[64px]">{t.nav.categories.split(' ')[0]}</span>
        </Link>
        <Link
          href="/income"
          className={cn(
            'flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[10px] font-medium min-w-[56px]',
            pathname === '/income' ? 'text-accent' : 'text-muted'
          )}
        >
          <TrendingUp className="h-5 w-5" />
          <span>{t.nav.income}</span>
        </Link>
      </nav>

      <QuickAddSheet open={quickAddOpen} onClose={() => setQuickAddOpen(false)} />
      <OnboardingWizard open={onboardingOpen} onClose={() => setOnboardingOpen(false)} />
    </div>
  );
}
