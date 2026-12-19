'use client';

import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Sparkles } from 'lucide-react';
import { Dialog } from '@/components/ui/Overlay';
import { Button } from '@/components/ui/Button';
import { Input, Label, Select } from '@/components/ui/Input';
import { MoneyInput } from '@/components/MoneyInput';
import { useApp } from '@/components/Providers';
import { useToast } from '@/components/ui/Toast';
import { apiFetch } from '@/lib/clientApi';
import { COLOR_PALETTE } from '@/lib/icons';
import { formatDigits } from '@/lib/bsDate';

export function OnboardingWizard({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { prefs, t, today, bootstrap, refreshBootstrap } = useApp();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [step, setStep] = React.useState(1);
  const [busy, setBusy] = React.useState(false);

  // Step 1: Account
  const [accName, setAccName] = React.useState('Cash');
  const [accType, setAccType] = React.useState<'cash' | 'bank' | 'wallet' | 'other'>('cash');
  const [accBalance, setAccBalance] = React.useState<number | null>(0);

  // Step 2: Income source
  const [incName, setIncName] = React.useState('Salary');
  const [incAmount, setIncAmount] = React.useState<number | null>(null);
  const [incDay, setIncDay] = React.useState(1);

  // Step 3: Category
  const [catName, setCatName] = React.useState('');

  // Step 4: First budget
  const [budgetCategoryId, setBudgetCategoryId] = React.useState('');
  const [budgetMonthly, setBudgetMonthly] = React.useState<number | null>(null);

  React.useEffect(() => {
    if (bootstrap?.categories?.length && !budgetCategoryId) {
      setBudgetCategoryId(bootstrap.categories[0]._id);
    }
  }, [bootstrap?.categories, budgetCategoryId]);

  const dismissOnboarding = async () => {
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ onboardingDismissed: true }),
      });
      await refreshBootstrap();
    } catch {
      // ignore
    }
    onClose();
  };

  const handleAddAccount = async () => {
    if (!accName.trim()) return;
    setBusy(true);
    try {
      await apiFetch('/api/accounts', {
        method: 'POST',
        body: JSON.stringify({
          name: accName.trim(),
          type: accType,
          openingBalance: accBalance ?? 0,
          color: COLOR_PALETTE[0],
        }),
      });
      await refreshBootstrap();
      toast(t.onboarding.doneAccount);
      setStep(2);
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddIncome = async () => {
    const firstAcc = bootstrap?.accounts?.[0];
    if (!incName.trim() || !incAmount || incAmount <= 0 || !firstAcc) {
      setStep(3);
      return;
    }
    setBusy(true);
    try {
      await apiFetch('/api/income-sources', {
        method: 'POST',
        body: JSON.stringify({
          name: incName.trim(),
          type: 'salary',
          amount: incAmount,
          creditDay: Math.min(32, Math.max(1, incDay)),
          accountId: firstAcc._id,
          startBs: { y: today.y, m: today.m },
        }),
      });
      await queryClient.invalidateQueries();
      toast(t.onboarding.doneIncome);
      setStep(3);
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleUseSuggestedCategories = async () => {
    setBusy(true);
    try {
      const res = await apiFetch<{ categories: { _id: string }[] }>(
        '/api/categories/suggested',
        { method: 'POST' }
      );
      await refreshBootstrap();
      if (res.categories[0]) setBudgetCategoryId(res.categories[0]._id);
      toast(t.categories.suggestedAdded);
      setStep(4);
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddCustomCategory = async () => {
    if (!catName.trim()) {
      setStep(4);
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<{ category: { _id: string } }>('/api/categories', {
        method: 'POST',
        body: JSON.stringify({ name: catName.trim(), color: COLOR_PALETTE[8], icon: 'Tag' }),
      });
      await refreshBootstrap();
      setBudgetCategoryId(res.category._id);
      toast(t.onboarding.doneCategories);
      setStep(4);
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveFirstBudget = async () => {
    if (budgetCategoryId && budgetMonthly && budgetMonthly > 0) {
      setBusy(true);
      try {
        await apiFetch('/api/budgets', {
          method: 'PUT',
          body: JSON.stringify({
            categoryId: budgetCategoryId,
            bs: { y: today.y, m: today.m },
            monthlyLimit: budgetMonthly,
            dailyLimit: null,
            dayOverrides: [],
            repeatMonthly: true,
          }),
        });
        await queryClient.invalidateQueries();
        toast(t.onboarding.doneBudget);
      } catch (err) {
        toast((err as Error).message, 'error');
      } finally {
        setBusy(false);
      }
    }
    await dismissOnboarding();
  };

  const steps = [
    t.onboarding.stepAccount,
    t.onboarding.stepIncome,
    t.onboarding.stepCategories,
    t.onboarding.stepBudget,
  ];

  return (
    <Dialog
      open={open}
      onClose={dismissOnboarding}
      title={t.onboarding.title}
      description={t.onboarding.subtitle}
    >
      {/* Progress pills */}
      <div className="mb-5 flex items-center gap-1.5">
        {steps.map((label, i) => {
          const s = i + 1;
          const active = s === step;
          const done = s < step;
          return (
            <div key={label} className="flex flex-1 flex-col gap-1">
              <div
                className={`h-1.5 rounded-full transition-colors ${
                  done || active ? 'bg-accent' : 'bg-surface-elevated'
                }`}
              />
              <span className="truncate text-[10px] text-muted">
                {done ? <Check className="inline h-3 w-3 text-accent mr-0.5" /> : null}
                {formatDigits(s, prefs.numerals)}
              </span>
            </div>
          );
        })}
      </div>

      {step === 1 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-text">{t.onboarding.stepAccount}</h3>
          <div>
            <Label>{t.accounts.name}</Label>
            <Input
              value={accName}
              onChange={(e) => setAccName(e.target.value)}
              placeholder={t.accounts.namePlaceholder}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{t.accounts.type}</Label>
              <Select
                value={accType}
                onChange={(e) =>
                  setAccType(e.target.value as 'cash' | 'bank' | 'wallet' | 'other')
                }
              >
                <option value="cash">{t.accounts.typeCash}</option>
                <option value="bank">{t.accounts.typeBank}</option>
                <option value="wallet">{t.accounts.typeWallet}</option>
                <option value="other">{t.accounts.typeOther}</option>
              </Select>
            </div>
            <div>
              <Label>{t.accounts.openingBalance}</Label>
              <MoneyInput
                valuePaisa={accBalance}
                onChangePaisa={setAccBalance}
                symbol={prefs.currencySymbol}
                numerals={prefs.numerals}
              />
            </div>
          </div>
          <div className="flex justify-between pt-3">
            <Button variant="ghost" onClick={() => setStep(2)}>
              {t.app.skip}
            </Button>
            <Button onClick={handleAddAccount} disabled={busy}>
              {t.app.next}
            </Button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-text">{t.onboarding.stepIncome}</h3>
          <div>
            <Label>{t.income.sourceName}</Label>
            <Input
              value={incName}
              onChange={(e) => setIncName(e.target.value)}
              placeholder={t.income.sourcePlaceholder}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{t.income.amount}</Label>
              <MoneyInput
                valuePaisa={incAmount}
                onChangePaisa={setIncAmount}
                symbol={prefs.currencySymbol}
                numerals={prefs.numerals}
              />
            </div>
            <div>
              <Label>{t.income.creditDay}</Label>
              <Input
                type="number"
                min={1}
                max={32}
                value={incDay}
                onChange={(e) => setIncDay(Number(e.target.value))}
              />
            </div>
          </div>
          <p className="text-xs text-muted">{t.income.creditDayHint}</p>
          <div className="flex justify-between pt-3">
            <Button variant="ghost" onClick={() => setStep(3)}>
              {t.app.skip}
            </Button>
            <Button onClick={handleAddIncome} disabled={busy}>
              {t.app.next}
            </Button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-text">{t.onboarding.stepCategories}</h3>
          <Button
            variant="secondary"
            className="w-full"
            onClick={handleUseSuggestedCategories}
            disabled={busy}
          >
            <Sparkles className="h-4 w-4 text-accent" />
            {t.categories.startWithSuggested}
          </Button>
          <div className="text-center text-xs text-muted">—</div>
          <div>
            <Label>{t.categories.nameEn}</Label>
            <Input
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="e.g. Tea & Snacks"
            />
          </div>
          <div className="flex justify-between pt-3">
            <Button variant="ghost" onClick={() => setStep(4)}>
              {t.app.skip}
            </Button>
            <Button onClick={handleAddCustomCategory} disabled={busy}>
              {t.app.next}
            </Button>
          </div>
        </div>
      )}

      {step === 4 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-text">{t.onboarding.stepBudget}</h3>
          {bootstrap?.categories && bootstrap.categories.length > 0 ? (
            <>
              <div>
                <Label>{t.transactions.category}</Label>
                <Select
                  value={budgetCategoryId}
                  onChange={(e) => setBudgetCategoryId(e.target.value)}
                >
                  {bootstrap.categories.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>{t.categories.monthlyLimit}</Label>
                <MoneyInput
                  valuePaisa={budgetMonthly}
                  onChangePaisa={setBudgetMonthly}
                  symbol={prefs.currencySymbol}
                  numerals={prefs.numerals}
                />
              </div>
            </>
          ) : (
            <p className="text-xs text-muted">{t.categories.emptyDesc}</p>
          )}
          <div className="flex justify-between pt-3">
            <Button variant="ghost" onClick={dismissOnboarding}>
              {t.onboarding.skipAll}
            </Button>
            <Button onClick={handleSaveFirstBudget} disabled={busy}>
              {t.app.finish}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
