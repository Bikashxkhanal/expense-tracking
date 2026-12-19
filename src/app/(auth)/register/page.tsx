'use client';

import * as React from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Input, Label } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { useApp } from '@/components/Providers';
import { apiFetch } from '@/lib/clientApi';

export default function RegisterPage() {
  const { t, prefs, setLocalPrefs } = useApp();

  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      });
      const next = new URLSearchParams(window.location.search).get('next');
      const destination = next?.startsWith('/') && !next.startsWith('//')
        ? next
        : '/dashboard';
      window.location.assign(destination);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent text-accent-foreground text-base font-bold">
          रू
        </div>
        <div>
          <h1 className="text-lg font-semibold text-text">{t.app.name}</h1>
          <p className="text-xs text-muted">{t.app.tagline}</p>
        </div>
      </div>

      <Card className="w-full max-w-sm p-6">
        <div className="mb-5">
          <h2 className="text-base font-semibold text-text">{t.auth.registerTitle}</h2>
          <p className="mt-1 text-xs text-muted">{t.auth.registerSubtitle}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="name">{t.auth.name}</Label>
            <Input
              id="name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Sita Sharma"
            />
          </div>
          <div>
            <Label htmlFor="email">{t.auth.email}</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>
          <div>
            <Label htmlFor="password">{t.auth.password}</Label>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t.auth.passwordHint}
            />
          </div>

          {error && (
            <p className="rounded-xl bg-danger-soft px-3 py-2 text-xs text-danger">
              {error}
            </p>
          )}

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? t.app.loading : t.auth.signUp}
          </Button>
        </form>

        <p className="mt-4 text-center text-xs text-muted">
          {t.auth.hasAccount}{' '}
          <Link href="/login" className="font-medium text-accent hover:underline">
            {t.auth.signIn}
          </Link>
        </p>
      </Card>

      <button
        type="button"
        onClick={() => setLocalPrefs({ language: prefs.language === 'en' ? 'ne' : 'en' })}
        className="mt-5 text-xs font-medium text-muted hover:text-text"
      >
        {prefs.language === 'en' ? 'नेपालीमा हेर्नुहोस्' : 'Switch to English'}
      </button>
    </div>
  );
}
