'use client';

import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  Copy,
  Pencil,
  Plus,
  Sparkles,
  Tags,
  Trash2,
  AlertTriangle,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Label, Select } from '@/components/ui/Input';
import { Badge, EmptyState, Skeleton, Switch } from '@/components/ui/Primitives';
import { Dialog, Sheet } from '@/components/ui/Overlay';
import { BsMonthPicker } from '@/components/BsMonthPicker';
import { MoneyInput } from '@/components/MoneyInput';
import { useToast } from '@/components/ui/Toast';
import { useApp } from '@/components/Providers';
import { apiFetch } from '@/lib/clientApi';
import {
  addBsMonths,
  daysInBsMonth,
  formatDigits,
  type BsYearMonth,
} from '@/lib/bsDate';
import { formatNPR } from '@/lib/money';
import { upsertBudgetSchema } from '@/lib/validators';
import { CATEGORY_ICON_NAMES, COLOR_PALETTE, getCategoryIcon } from '@/lib/icons';
import { buildMonthSchedule, getBudgetStatus, previewBudget, type BudgetDayOverride } from '@/services/budget-client';

interface BudgetRow {
  categoryId: string;
  name: string;
  nameNe: string;
  color: string;
  icon: string;
  archived: boolean;
  sortOrder: number;
  monthlyLimit: number | null;
  dailyLimit: number | null;
  dayOverrides: BudgetDayOverride[];
  repeatMonthly: boolean;
  allocated: number;
  spent: number;
  remaining: number;
  status: 'ok' | 'warning' | 'over';
  dailyExceedsMonthly: boolean;
  hasBudget: boolean;
  monthAllocated: number;
}

function CategoryBudgetEditor({
  row,
  ym,
  onSaved,
}: {
  row: BudgetRow;
  ym: BsYearMonth;
  onSaved: () => void;
}) {
  const { prefs, t } = useApp();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const maxDay = daysInBsMonth(ym.y, ym.m);

  const [monthlyLimit, setMonthlyLimit] = React.useState<number | null>(row.monthlyLimit);
  const [dailyLimit, setDailyLimit] = React.useState<number | null>(row.dailyLimit);
  const [repeatMonthly, setRepeatMonthly] = React.useState(row.repeatMonthly);
  const [overrides, setOverrides] = React.useState<BudgetDayOverride[]>(row.dayOverrides ?? []);
  const [budgetMode, setBudgetMode] = React.useState<'daily' | 'monthly' | 'both'>(
    row.dailyLimit !== null && row.monthlyLimit !== null
      ? 'both'
      : row.dailyLimit !== null
        ? 'daily'
        : 'monthly'
  );
  const [newOvDay, setNewOvDay] = React.useState(1);
  const [newOvAmount, setNewOvAmount] = React.useState<number | null>(null);
  const [overrideError, setOverrideError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setMonthlyLimit(row.monthlyLimit);
    setDailyLimit(row.dailyLimit);
    setRepeatMonthly(row.repeatMonthly);
    setOverrides(row.dayOverrides ?? []);
  }, [row.categoryId, row.monthlyLimit, row.dailyLimit, row.repeatMonthly, row.dayOverrides, ym.y, ym.m]);

  const preview = React.useMemo(
    () =>
      previewBudget(
        { monthlyLimit, dailyLimit, dayOverrides: overrides },
        ym.y,
        ym.m
      ),
    [monthlyLimit, dailyLimit, overrides, ym.y, ym.m]
  );

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = upsertBudgetSchema.safeParse({
        categoryId: row.categoryId,
        bs: ym,
        monthlyLimit,
        dailyLimit,
        dayOverrides: overrides,
        repeatMonthly,
      });
      if (!payload.success) throw new Error(payload.error.issues[0]?.message ?? t.app.unexpectedError);
      return apiFetch('/api/budgets', {
        method: 'PUT',
        body: JSON.stringify(payload.data),
      });
    },
    onSuccess: () => {
      toast(t.categories.budgetSaved);
      onSaved();
    },
    onMutate: async () => {
      const queryKey = ['budgets', ym.y, ym.m];
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueriesData<{ budgets: BudgetRow[] }>({ queryKey });
      const computation = previewBudget({ monthlyLimit, dailyLimit, dayOverrides: overrides }, ym.y, ym.m);
      queryClient.setQueriesData<{ budgets: BudgetRow[] }>({ queryKey }, (current) => current && ({
        ...current,
        budgets: current.budgets.map((item) => item.categoryId !== row.categoryId ? item : {
          ...item,
          monthlyLimit,
          dailyLimit,
          dayOverrides: overrides,
          repeatMonthly,
          hasBudget: true,
          allocated: computation.monthlyAllocated,
          monthAllocated: computation.monthlyAllocated,
          dailyExceedsMonthly: computation.dailyExceedsMonthly,
          remaining: computation.monthlyAllocated - item.spent,
          status: getBudgetStatus(computation.monthlyAllocated, item.spent),
        }),
      }));
      return { previous };
    },
    onError: (err: Error, _variables, context) => {
      context?.previous.forEach(([key, value]) => queryClient.setQueryData(key, value));
      toast(err.message, 'error');
    },
  });

  const clearMutation = useMutation({
    mutationFn: () => apiFetch(`/api/budgets/${row.categoryId}?y=${ym.y}&m=${ym.m}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast(t.categories.budgetCleared);
      onSaved();
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const handleAddOverride = () => {
    if (newOvDay < 1 || newOvDay > maxDay || newOvAmount === null || newOvAmount < 0) {
      setOverrideError(t.categories.invalidOverride);
      return;
    }
    if (overrides.some((override) => override.day === newOvDay)) {
      setOverrideError(t.categories.duplicateOverride);
      return;
    }
    setOverrideError(null);
    setOverrides((prev) => {
      const next = [...prev];
      next.push({ day: newOvDay, amount: newOvAmount });
      return next.sort((a, b) => a.day - b.day);
    });
    setNewOvAmount(null);
  };

  const moneyOpts = { symbol: prefs.currencySymbol, numerals: prefs.numerals };

  return (
    <div className="border-t border-border bg-surface-elevated/35 p-4 space-y-4">
      <div className="space-y-2">
        <Label>{t.categories.budgetType}</Label>
        <div className="grid grid-cols-3 rounded-xl border border-border bg-surface-elevated p-1" role="group" aria-label={t.categories.budgetType}>
          {(['daily', 'monthly', 'both'] as const).map((mode) => (
            <button key={mode} type="button" onClick={() => {
              setBudgetMode(mode);
              if (mode === 'daily') setMonthlyLimit(null);
              if (mode === 'monthly') setDailyLimit(null);
            }} className={`min-h-11 rounded-lg px-2 text-xs font-medium ${budgetMode === mode ? 'bg-surface text-text shadow-sm' : 'text-muted'}`} aria-pressed={budgetMode === mode}>
              {mode === 'daily' ? t.categories.daily : mode === 'monthly' ? t.categories.monthly : t.categories.both}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {budgetMode !== 'monthly' && <div>
          <Label>{t.categories.dailyLimit}</Label>
          <MoneyInput
            valuePaisa={dailyLimit}
            onChangePaisa={setDailyLimit}
            symbol={prefs.currencySymbol}
            numerals={prefs.numerals}
            placeholder="0"
          />
        </div>}
        {budgetMode !== 'daily' && <div>
          <Label>{t.categories.monthlyLimit}</Label>
          <MoneyInput
            valuePaisa={monthlyLimit}
            onChangePaisa={setMonthlyLimit}
            symbol={prefs.currencySymbol}
            numerals={prefs.numerals}
            placeholder="0"
          />
        </div>}
      </div>

      <div className="grid grid-cols-7 gap-1" aria-label={t.categories.monthSchedule}>
        {buildMonthSchedule({ monthlyLimit, dailyLimit, dayOverrides: overrides }, ym.y, ym.m).map((item) => (
          <div key={item.day} className={`rounded-lg border px-1 py-1.5 text-center ${item.isOverride ? 'border-accent bg-accent-soft' : 'border-border bg-surface'}`} title={`${t.categories.dayOfMonth} ${formatDigits(item.day, prefs.numerals)}`}>
            <div className="text-[10px] text-muted">{formatDigits(item.day, prefs.numerals)}</div>
            <div className="money-value truncate text-[9px] font-medium text-text">{formatNPR(item.amount, moneyOpts)}</div>
          </div>
        ))}
      </div>

      {/* Allocation preview */}
      <div className="rounded-xl border border-border bg-surface px-3.5 py-2.5 text-xs">
        <span className="font-medium text-muted">{t.categories.allocationPreview}: </span>
        <span className="money-value font-semibold text-text tabular-nums">
          {formatNPR(preview.baseDailySpread, moneyOpts)} {t.categories.perDay},{' '}
          {formatNPR(preview.monthlyAllocated, moneyOpts)} {t.categories.thisMonth}
        </span>
        <span className="ml-1 text-muted">
          ({formatDigits(preview.daysCount, prefs.numerals)} {t.categories.days})
        </span>
      </div>

      {preview.dailyExceedsMonthly && (
        <div className="flex items-start gap-2 rounded-xl bg-warning-soft px-3 py-2 text-xs text-warning">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{t.categories.dailyExceedsMonthlyWarning}</span>
        </div>
      )}

      {/* Day overrides */}
      <div className="space-y-2">
        <Label>{t.categories.dayOverrides}</Label>
        {overrides.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {overrides.map((ov) => (
              <span
                key={ov.day}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-xs tabular-nums"
              >
                <span className="font-medium text-text">
                  {t.categories.dayOfMonth} {formatDigits(ov.day, prefs.numerals)}:
                </span>
                <span className="money-value text-accent font-semibold">
                  {formatNPR(ov.amount, moneyOpts)}
                </span>
                <button
                  type="button"
                  onClick={() => setOverrides((p) => p.filter((x) => x.day !== ov.day))}
                  aria-label={t.categories.remove}
                  className="text-muted hover:text-danger ml-0.5"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-24">
            <Input
              type="number"
              min={1}
              max={maxDay}
              value={newOvDay}
              onChange={(e) => setNewOvDay(Number(e.target.value))}
              aria-label={t.categories.dayOfMonth}
            />
          </div>
          <div className="flex-1 min-w-[140px]">
            <MoneyInput
              valuePaisa={newOvAmount}
              onChangePaisa={setNewOvAmount}
              symbol={prefs.currencySymbol}
              numerals={prefs.numerals}
              placeholder={t.categories.overrideAmount}
            />
          </div>
          <Button variant="outline" size="md" onClick={handleAddOverride} disabled={overrides.some((override) => override.day === newOvDay)}>
            <Plus className="h-4 w-4" />
            {t.app.add}
          </Button>
        </div>
        {overrideError && <p className="text-xs text-danger" role="alert">{overrideError}</p>}
      </div>

      <div className="sticky bottom-[-1rem] z-10 flex flex-col gap-3 border-t border-border bg-surface/95 pt-3 pb-[calc(0.25rem+env(safe-area-inset-bottom))] backdrop-blur sm:flex-row sm:items-center sm:justify-between">
        <label className="flex items-center gap-2.5 text-xs font-medium text-text cursor-pointer">
          <Switch checked={repeatMonthly} onCheckedChange={setRepeatMonthly} />
          {t.categories.repeatMonthly}
        </label>
        <div className="flex gap-2">
        {row.hasBudget && <Button variant="danger" onClick={() => clearMutation.mutate()} disabled={clearMutation.isPending}>{t.categories.clearBudget}</Button>}
        <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending || (monthlyLimit === null && dailyLimit === null && overrides.length === 0)}>
          {saveMutation.isPending ? t.app.loading : t.categories.saveBudget}
        </Button>
        </div>
      </div>
    </div>
  );
}

export default function CategoriesPage() {
  const { prefs, t, today, getCategoryLabel } = useApp();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [selectedMonth, setSelectedMonth] = React.useState<BsYearMonth>({
    y: today.y,
    m: today.m,
  });
  const [showArchived, setShowArchived] = React.useState(false);
  const [budgetEditorRow, setBudgetEditorRow] = React.useState<BudgetRow | null>(null);
  React.useEffect(() => setBudgetEditorRow(null), [selectedMonth.y, selectedMonth.m]);

  // Create/edit category dialog
  const [catDialogOpen, setCatDialogOpen] = React.useState(false);
  const [editingCat, setEditingCat] = React.useState<BudgetRow | null>(null);
  const [catName, setCatName] = React.useState('');
  const [catNameNe, setCatNameNe] = React.useState('');
  const [catColor, setCatColor] = React.useState<string>(COLOR_PALETTE[0]);
  const [catIcon, setCatIcon] = React.useState('Tag');

  // Reassign delete dialog
  const [reassignRow, setReassignRow] = React.useState<BudgetRow | null>(null);
  const [reassignTargetId, setReassignTargetId] = React.useState('');

  const budgetsQ = useQuery({
    queryKey: ['budgets', selectedMonth.y, selectedMonth.m, showArchived],
    queryFn: () =>
      apiFetch<{ budgets: BudgetRow[]; daysInMonth: number }>(
        `/api/budgets?y=${selectedMonth.y}&m=${selectedMonth.m}&includeArchived=${showArchived}`
      ),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['budgets'] });
    queryClient.invalidateQueries({ queryKey: ['analytics'] });
    queryClient.invalidateQueries({ queryKey: ['bootstrap'] });
  };

  const suggestedMutation = useMutation({
    mutationFn: () => apiFetch('/api/categories/suggested', { method: 'POST' }),
    onSuccess: () => {
      toast(t.categories.suggestedAdded);
      invalidateAll();
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const copyPrevMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ copiedCount: number }>('/api/budgets/copy', {
        method: 'POST',
        body: JSON.stringify({
          from: addBsMonths(selectedMonth, -1),
          to: selectedMonth,
        }),
      }),
    onSuccess: (res) => {
      toast(
        res.copiedCount > 0 ? t.categories.copiedBudgets : t.categories.noBudgetsToCopy,
        res.copiedCount > 0 ? 'success' : 'info'
      );
      invalidateAll();
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const saveCategoryMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: catName.trim(),
        nameNe: catNameNe.trim(),
        color: catColor,
        icon: catIcon,
      };
      if (editingCat) {
        return apiFetch(`/api/categories/${editingCat.categoryId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return apiFetch('/api/categories', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      toast(t.app.saved);
      setCatDialogOpen(false);
      setEditingCat(null);
      invalidateAll();
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const archiveMutation = useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) =>
      apiFetch(`/api/categories/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ archived }),
      }),
    onSuccess: () => {
      toast(t.app.saved);
      invalidateAll();
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const reorderMutation = useMutation({
    mutationFn: async ({ a, b }: { a: BudgetRow; b: BudgetRow }) => {
      await Promise.all([
        apiFetch(`/api/categories/${a.categoryId}`, {
          method: 'PATCH',
          body: JSON.stringify({ sortOrder: b.sortOrder }),
        }),
        apiFetch(`/api/categories/${b.categoryId}`, {
          method: 'PATCH',
          body: JSON.stringify({ sortOrder: a.sortOrder }),
        }),
      ]);
    },
    onSuccess: invalidateAll,
  });

  const handleDeleteCategory = async (row: BudgetRow) => {
    try {
      await apiFetch(`/api/categories/${row.categoryId}`, { method: 'DELETE' });
      toast(t.app.deleted);
      invalidateAll();
    } catch (err: unknown) {
      const anyErr = err as { code?: string; message?: string };
      if (anyErr.code === 'CATEGORY_HAS_TRANSACTIONS') {
        const others = (budgetsQ.data?.budgets ?? []).filter(
          (b) => b.categoryId !== row.categoryId && !b.archived
        );
        setReassignTargetId(others[0]?.categoryId ?? '');
        setReassignRow(row);
      } else {
        toast(anyErr.message ?? t.app.unexpectedError, 'error');
      }
    }
  };

  const handleConfirmReassignDelete = async () => {
    if (!reassignRow || !reassignTargetId) return;
    try {
      await apiFetch(
        `/api/categories/${reassignRow.categoryId}?reassignTo=${reassignTargetId}`,
        { method: 'DELETE' }
      );
      toast(t.app.deleted);
      setReassignRow(null);
      invalidateAll();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };

  const openCreateDialog = () => {
    setEditingCat(null);
    setCatName('');
    setCatNameNe('');
    setCatColor(COLOR_PALETTE[0]);
    setCatIcon('Tag');
    setCatDialogOpen(true);
  };

  const openEditDialog = (row: BudgetRow) => {
    setEditingCat(row);
    setCatName(row.name);
    setCatNameNe(row.nameNe ?? '');
    setCatColor(row.color);
    setCatIcon(row.icon);
    setCatDialogOpen(true);
  };

  const rows = budgetsQ.data?.budgets ?? [];
  const moneyOpts = { symbol: prefs.currencySymbol, numerals: prefs.numerals };
  const totalAllocated = rows.filter((r) => !r.archived).reduce((total, row) => total + row.monthAllocated, 0);
  const totalSpent = rows.filter((r) => !r.archived).reduce((total, row) => total + row.spent, 0);
  const budgetedCount = rows.filter((row) => row.hasBudget && !row.archived).length;
  const overCount = rows.filter((row) => row.status === 'over' && row.hasBudget && !row.archived).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-text">
            {t.categories.title}
          </h1>
          <p className="text-xs text-muted mt-0.5">{t.categories.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <BsMonthPicker value={selectedMonth} onChange={setSelectedMonth} />
          <Button variant="outline" onClick={() => copyPrevMutation.mutate()}>
            <Copy className="h-4 w-4" />
            {t.categories.copyFromPrev}
          </Button>
          <Button onClick={openCreateDialog}>
            <Plus className="h-4 w-4" />
            {t.categories.addCategory}
          </Button>
        </div>
      </div>

      {rows.length > 0 && <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Card className="p-3"><p className="text-xs text-muted">{t.categories.totalMonthlyBudget}</p><p className="money-value mt-1 text-sm font-semibold tabular-nums">{formatNPR(totalAllocated, moneyOpts)}</p></Card>
        <Card className="p-3"><p className="text-xs text-muted">{t.categories.spentThisMonth}</p><p className="money-value mt-1 text-sm font-semibold tabular-nums">{formatNPR(totalSpent, moneyOpts)}</p></Card>
        <Card className="p-3"><p className="text-xs text-muted">{t.categories.remaining}</p><p className="money-value mt-1 text-sm font-semibold tabular-nums">{formatNPR(totalAllocated - totalSpent, moneyOpts)}</p></Card>
        <Card className="p-3"><p className="text-xs text-muted">{t.categories.categoriesOverBudget}</p><p className="mt-1 text-sm font-semibold tabular-nums">{formatDigits(overCount, prefs.numerals)}</p></Card>
      </div>}
      {rows.length > 0 && budgetedCount === 0 && <Card className="flex flex-col gap-3 border-accent/30 bg-accent-soft/40 p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-text">{t.categories.setBudgetPrompt}</p>
        <Button variant="outline" onClick={() => setBudgetEditorRow(rows.find((row) => !row.archived) ?? null)}>{t.categories.setBudget}</Button>
      </Card>}

      <div className="flex items-center justify-between gap-2">
        <label className="inline-flex items-center gap-2 text-xs text-muted cursor-pointer">
          <Switch checked={showArchived} onCheckedChange={setShowArchived} />
          {t.categories.showArchived}
        </label>
        {rows.length > 0 && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => suggestedMutation.mutate()}
            disabled={suggestedMutation.isPending}
          >
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            {t.categories.startWithSuggested}
          </Button>
        )}
      </div>

      {budgetsQ.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      ) : budgetsQ.isError ? (
        <Card className="flex items-center justify-between gap-3 p-4">
          <p className="text-sm text-danger">{t.app.unexpectedError}</p>
          <Button variant="outline" onClick={() => budgetsQ.refetch()}>{t.app.retry}</Button>
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Tags className="h-5 w-5" />}
            title={t.categories.emptyTitle}
            description={t.categories.emptyDesc}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={() => suggestedMutation.mutate()}>
                  <Sparkles className="h-4 w-4" />
                  {t.categories.startWithSuggested}
                </Button>
                <Button variant="outline" onClick={openCreateDialog}>
                  <Plus className="h-4 w-4" />
                  {t.categories.addCategory}
                </Button>
              </div>
            }
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {rows.map((row, idx) => {
            const Icon = getCategoryIcon(row.icon);
            const pct =
              row.allocated > 0 ? Math.min(100, Math.round((row.spent / row.allocated) * 100)) : 0;

            return (
              <Card key={row.categoryId} className="overflow-hidden">
                <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    type="button"
                    onClick={() => !row.archived && setBudgetEditorRow(row)}
                    aria-label={`${row.hasBudget ? t.categories.editBudget : t.categories.setBudget}: ${getCategoryLabel({ name: row.name, nameNe: row.nameNe })}`}
                    className="flex flex-1 items-center gap-3 text-left min-w-0"
                  >
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-accent-foreground"
                      style={{ backgroundColor: row.color }}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="truncate text-sm font-semibold text-text">
                          {getCategoryLabel({ name: row.name, nameNe: row.nameNe })}
                        </span>
                        {row.archived && <Badge>{t.app.archived}</Badge>}
                        {!row.hasBudget && <Badge>{t.categories.noBudget}</Badge>}
                        {row.hasBudget && (
                          <Badge
                            variant={
                              row.status === 'over'
                                ? 'danger'
                                : row.status === 'warning'
                                  ? 'warning'
                                  : 'success'
                            }
                          >
                            {row.status === 'over'
                              ? t.dashboard.statusOver
                              : row.status === 'warning'
                                ? t.dashboard.statusWarning
                                : t.dashboard.statusOk}
                          </Badge>
                        )}
                      </div>
                      <div className="mt-1 flex items-center gap-3 text-xs text-muted tabular-nums">
                        {row.hasBudget && <span className="money-value">
                          {row.dailyLimit !== null && row.monthlyLimit !== null
                            ? `${formatNPR(row.dailyLimit, moneyOpts)} ${t.categories.perDay} · ${formatNPR(row.monthlyLimit, moneyOpts)} ${t.categories.perMonth}`
                            : row.dailyLimit !== null
                              ? `${formatNPR(row.dailyLimit, moneyOpts)} ${t.categories.perDay}`
                              : row.monthlyLimit !== null
                                ? `${formatNPR(row.monthlyLimit, moneyOpts)} ${t.categories.perMonth}`
                                : t.categories.specialDaysOnly}
                        </span>}
                        <span className="money-value">
                          {t.categories.spentThisMonth}: {formatNPR(row.spent, moneyOpts)}
                        </span>
                        {row.allocated > 0 && (
                          <span className="money-value">
                            / {formatNPR(row.allocated, moneyOpts)}
                          </span>
                        )}
                      </div>
                      {row.allocated > 0 && (
                        <div className="mt-2 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-surface-elevated">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${pct}%`,
                              backgroundColor:
                                row.status === 'over'
                                  ? 'var(--danger)'
                                  : row.status === 'warning'
                                    ? 'var(--warning)'
                                    : row.color,
                            }}
                          />
                        </div>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center justify-end gap-1">
                    {!row.archived && <Button size="sm" className="min-h-[44px]" variant={row.hasBudget ? 'outline' : 'primary'} onClick={() => setBudgetEditorRow(row)}>{row.hasBudget ? t.categories.editBudget : t.categories.setBudget}</Button>}
                    {idx > 0 && (
                      <button
                        type="button"
                        onClick={() => reorderMutation.mutate({ a: row, b: rows[idx - 1] })}
                        aria-label={t.categories.moveUp}
                        className="flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:bg-surface-elevated hover:text-text"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {idx < rows.length - 1 && (
                      <button
                        type="button"
                        onClick={() => reorderMutation.mutate({ a: row, b: rows[idx + 1] })}
                        aria-label={t.categories.moveDown}
                        className="flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:bg-surface-elevated hover:text-text"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditDialog(row)}
                      aria-label={t.app.edit}
                      className="flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:bg-surface-elevated hover:text-text"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        archiveMutation.mutate({ id: row.categoryId, archived: !row.archived })
                      }
                      aria-label={row.archived ? t.app.unarchive : t.app.archive}
                      className="flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:bg-surface-elevated hover:text-text"
                    >
                      <Archive className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCategory(row)}
                      aria-label={t.app.delete}
                      className="flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:bg-danger-soft hover:text-danger"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Sheet
        open={Boolean(budgetEditorRow)}
        onClose={() => setBudgetEditorRow(null)}
        side="bottom"
        title={budgetEditorRow ? `${budgetEditorRow.hasBudget ? t.categories.editBudget : t.categories.setBudget} · ${getCategoryLabel({ name: budgetEditorRow.name, nameNe: budgetEditorRow.nameNe })}` : t.categories.setBudget}
        subtitle={`${formatDigits(selectedMonth.y, prefs.numerals)} · ${t.categories.thisMonth}`}
      >
        {budgetEditorRow && <CategoryBudgetEditor
          row={budgetEditorRow}
          ym={selectedMonth}
          onSaved={() => {
            invalidateAll();
            setBudgetEditorRow(null);
          }}
        />}
      </Sheet>

      {/* Create / Edit Category Dialog */}
      <Dialog
        open={catDialogOpen}
        onClose={() => setCatDialogOpen(false)}
        title={editingCat ? t.categories.editCategory : t.categories.addCategory}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveCategoryMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label>{t.categories.nameEn}</Label>
              <Input
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="e.g. Food"
              />
            </div>
            <div>
              <Label>
                {t.categories.nameNe} ({t.app.optional})
              </Label>
              <Input
                value={catNameNe}
                onChange={(e) => setCatNameNe(e.target.value)}
                placeholder="जस्तै: खाना"
              />
            </div>
          </div>

          <div>
            <Label>{t.categories.color}</Label>
            <div className="flex flex-wrap gap-2">
              {COLOR_PALETTE.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCatColor(c)}
                  className={`h-8 w-8 rounded-full transition-transform ${
                    catColor === c ? 'scale-110 ring-2 ring-accent ring-offset-2 ring-offset-surface' : ''
                  }`}
                  style={{ backgroundColor: c }}
                  aria-label={c}
                />
              ))}
            </div>
          </div>

          <div>
            <Label>{t.categories.icon}</Label>
            <div className="grid grid-cols-6 gap-2 max-h-40 overflow-y-auto p-1">
              {CATEGORY_ICON_NAMES.map((iconName) => {
                const Icon = getCategoryIcon(iconName);
                const selected = catIcon === iconName;
                return (
                  <button
                    key={iconName}
                    type="button"
                    onClick={() => setCatIcon(iconName)}
                    className={`flex h-10 items-center justify-center rounded-xl border transition-colors ${
                      selected
                        ? 'border-accent bg-accent-soft text-accent'
                        : 'border-border bg-surface text-muted hover:text-text'
                    }`}
                    aria-label={iconName}
                  >
                    <Icon className="h-4 w-4" />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setCatDialogOpen(false)}>
              {t.app.cancel}
            </Button>
            <Button type="submit" disabled={saveCategoryMutation.isPending}>
              {t.app.save}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Reassign Delete Dialog */}
      <Dialog
        open={Boolean(reassignRow)}
        onClose={() => setReassignRow(null)}
        title={t.categories.deleteWithTxTitle}
        description={t.categories.deleteWithTxDesc}
      >
        <div className="space-y-4">
          <div>
            <Label>{t.categories.reassignTo}</Label>
            <Select
              value={reassignTargetId}
              onChange={(e) => setReassignTargetId(e.target.value)}
            >
              {rows
                .filter((r) => r.categoryId !== reassignRow?.categoryId && !r.archived)
                .map((r) => (
                  <option key={r.categoryId} value={r.categoryId}>
                    {getCategoryLabel({ name: r.name, nameNe: r.nameNe })}
                  </option>
                ))}
            </Select>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                if (!reassignRow) return;
                archiveMutation.mutate({ id: reassignRow.categoryId, archived: true });
                setReassignRow(null);
              }}
            >
              {t.categories.archiveInstead}
            </Button>
            <Button
              variant="danger"
              disabled={!reassignTargetId}
              onClick={handleConfirmReassignDelete}
            >
              {t.categories.reassignAndDelete}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
