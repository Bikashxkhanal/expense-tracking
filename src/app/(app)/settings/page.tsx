'use client';

import * as React from 'react';
import { Download } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Label, Select } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { useApp, type ClientPreferences } from '@/components/Providers';
import { apiFetch } from '@/lib/clientApi';

export default function SettingsPage() {
  const { prefs, t, bootstrap, setLocalPrefs, refreshBootstrap } = useApp();
  const { toast } = useToast();

  const [name, setName] = React.useState(bootstrap?.user?.name ?? '');
  const [savingProfile, setSavingProfile] = React.useState(false);

  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [savingPassword, setSavingPassword] = React.useState(false);

  React.useEffect(() => {
    if (bootstrap?.user?.name) setName(bootstrap.user.name);
  }, [bootstrap?.user?.name]);

  const updatePref = async (patch: Partial<ClientPreferences>) => {
    const before = prefs;
    setLocalPrefs(patch);
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ preferences: patch }),
      });
      toast(t.app.saved);
      await refreshBootstrap();
    } catch (err) {
      setLocalPrefs(before);
      toast((err as Error).message, 'error');
    }
  };

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSavingProfile(true);
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: name.trim() }),
      });
      toast(t.app.saved);
      await refreshBootstrap();
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast(t.settings.passwordsDoNotMatch, 'error');
      return;
    }
    setSavingPassword(true);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast(t.settings.passwordUpdated);
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-text">{t.settings.title}</h1>
        <p className="text-xs text-muted mt-0.5">{t.settings.subtitle}</p>
      </div>

      {/* Preferences */}
      <Card>
        <CardHeader>
          <CardTitle>{t.settings.preferencesTitle}</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label>{t.settings.theme}</Label>
            <Select
              value={prefs.theme}
              onChange={(e) =>
                updatePref({ theme: e.target.value as ClientPreferences['theme'] })
              }
            >
              <option value="system">{t.settings.themeSystem}</option>
              <option value="light">{t.settings.themeLight}</option>
              <option value="dark">{t.settings.themeDark}</option>
            </Select>
          </div>
          <div>
            <Label>{t.settings.language}</Label>
            <Select
              value={prefs.language}
              onChange={(e) =>
                updatePref({ language: e.target.value as ClientPreferences['language'] })
              }
            >
              <option value="en">{t.settings.langEn}</option>
              <option value="ne">{t.settings.langNe}</option>
            </Select>
          </div>
          <div>
            <Label>{t.settings.numerals}</Label>
            <Select
              value={prefs.numerals}
              onChange={(e) =>
                updatePref({ numerals: e.target.value as ClientPreferences['numerals'] })
              }
            >
              <option value="latin">{t.settings.numLatin}</option>
              <option value="devanagari">{t.settings.numDevanagari}</option>
            </Select>
          </div>
          <div>
            <Label>{t.settings.currencySymbol}</Label>
            <Select
              value={prefs.currencySymbol}
              onChange={(e) =>
                updatePref({
                  currencySymbol: e.target.value as ClientPreferences['currencySymbol'],
                })
              }
            >
              <option value="Rs.">Rs.</option>
              <option value="रू">रू</option>
              <option value="NPR">NPR</option>
            </Select>
          </div>
          <div>
            <Label>{t.settings.weekStart}</Label>
            <Select
              value={prefs.weekStart}
              onChange={(e) =>
                updatePref({ weekStart: e.target.value as ClientPreferences['weekStart'] })
              }
            >
              <option value="sunday">{t.settings.sunday}</option>
              <option value="monday">{t.settings.monday}</option>
              <option value="saturday">{t.settings.saturday}</option>
            </Select>
          </div>
          <div>
            <Label>{t.settings.defaultChartView}</Label>
            <Select
              value={prefs.monthStartView}
              onChange={(e) =>
                updatePref({
                  monthStartView: e.target.value as ClientPreferences['monthStartView'],
                })
              }
            >
              <option value="daily">{t.dashboard.dailyView}</option>
              <option value="cumulative">{t.dashboard.cumulativeView}</option>
            </Select>
          </div>
          <label className="flex min-h-11 items-center gap-3 rounded-xl border border-border px-3 text-sm text-text sm:col-span-2">
            <input type="checkbox" checked={prefs.hideAmounts} onChange={(e) => updatePref({ hideAmounts: e.target.checked })} className="h-5 w-5 accent-accent" />
            {t.settings.hideAmounts}
          </label>
        </CardContent>
      </Card>

      {/* Profile */}
      <Card>
        <CardHeader>
          <CardTitle>{t.settings.profileTitle}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={saveName} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label>{t.settings.name}</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div>
                <Label>{t.settings.email}</Label>
                <Input value={bootstrap?.user?.email ?? ''} disabled />
              </div>
            </div>
            <Button type="submit" disabled={savingProfile}>
              {t.app.save}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Export CSV */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>{t.settings.exportTitle}</CardTitle>
            <CardDescription>{t.settings.exportDesc}</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <a href="/api/transactions/export">
            <Button variant="outline">
              <Download className="h-4 w-4" />
              {t.settings.exportCsv}
            </Button>
          </a>
        </CardContent>
      </Card>

      {/* Change Password */}
      <Card>
        <CardHeader>
          <CardTitle>{t.settings.passwordTitle}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div>
              <Label>{t.settings.currentPassword}</Label>
              <Input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label>{t.settings.newPassword}</Label>
                <Input
                  type="password"
                  minLength={8}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>
              <div>
                <Label>{t.settings.confirmPassword}</Label>
                <Input
                  type="password"
                  minLength={8}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>
            </div>
            <Button type="submit" variant="secondary" disabled={savingPassword}>
              {t.settings.updatePassword}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Calendar info */}
      <Card className="p-4">
        <p className="text-xs font-medium text-text">{t.settings.calendarInfo}</p>
        <p className="mt-1 text-xs text-muted">{t.settings.calendarInfoText}</p>
      </Card>
    </div>
  );
}
