'use client';

import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Pause,
  Play,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  TrendingUp,
  RotateCcw,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Label, Select, Textarea } from '@/components/ui/Input';
import { Badge, EmptyState, Skeleton } from '@/components/ui/Primitives';
import { Dialog } from '@/components/ui/Overlay';
import { MoneyInput } from '@/components/MoneyInput';
import { QuickAddSheet, type EditableTransaction } from '@/components/QuickAddSheet';
import { useToast } from '@/components/ui/Toast';
import { useApp } from '@/components/Providers';
import { apiFetch } from '@/lib/clientApi';
import {
  addBsMonths,
  formatBs,
  formatBsYearMonth,
  formatDigits,
  type BsDate,
  type BsYearMonth,
} from '@/lib/bsDate';
import { formatNPR } from '@/lib/money';

interface AutoHistoryItem {
  _id: string;
  amount: number;
  bs: BsDate;
  accountId: string;
  note: string;
}

interface IncomeSourceItem {
  _id: string;
  name: string;
  type: 'salary' | 'business' | 'freelance' | 'rent' | 'other';
  amount: number;
  creditDay: number;
  accountId: string;
  startBs: BsYearMonth;
  endBs: BsYearMonth | null;
  isActive: boolean;
  skippedMonths: BsYearMonth[];
  notes: string;
  nextCreditDate: BsDate | null;
  history: AutoHistoryItem[];
}

export default function IncomePage() {
  const { prefs, t, today, bootstrap } = useApp();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingSource, setEditingSource] = React.useState<IncomeSourceItem | null>(null);
  const [oneOffOpen, setOneOffOpen] = React.useState(false);
  const [editingTx, setEditingTx] = React.useState<EditableTransaction | null>(null);

  const [name, setName] = React.useState('');
  const [type, setType] = React.useState<IncomeSourceItem['type']>('salary');
  const [amount, setAmount] = React.useState<number | null>(null);
  const [creditDay, setCreditDay] = React.useState(1);
  const [accountId, setAccountId] = React.useState('');
  const [startMode, setStartMode] = React.useState<'this' | 'next'>('this');
  const [notes, setNotes] = React.useState('');

  const sourcesQ = useQuery({
    queryKey: ['income-sources'],
    queryFn: () =>
      apiFetch<{ incomeSources: IncomeSourceItem[] }>('/api/income-sources'),
  });

  const accounts = bootstrap?.accounts ?? [];
  const accountMap = new Map(accounts.map((a) => [a._id, a]));

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['income-sources'] });
    queryClient.invalidateQueries({ queryKey: ['transactions'] });
    queryClient.invalidateQueries({ queryKey: ['analytics'] });
    queryClient.invalidateQueries({ queryKey: ['accounts'] });
    queryClient.invalidateQueries({ queryKey: ['bootstrap'] });
  };

  const syncMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ created: number }>('/api/income-sources/sync', { method: 'POST' }),
    onSuccess: (res) => {
      toast(`${t.income.synced} (${formatDigits(res.created, prefs.numerals)} ${t.income.created})`);
      invalidateAll();
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const saveSourceMutation = useMutation({
    mutationFn: () => {
      if (!amount || amount <= 0) throw new Error('Enter a valid monthly amount.');
      if (!accountId) throw new Error('Select an account.');

      if (editingSource) {
        return apiFetch(`/api/income-sources/${editingSource._id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: name.trim(),
            type,
            amount,
            creditDay: Math.min(32, Math.max(1, creditDay)),
            accountId,
            notes: notes.trim(),
          }),
        });
      }

      const startBs =
        startMode === 'next'
          ? addBsMonths({ y: today.y, m: today.m }, 1)
          : { y: today.y, m: today.m };

      return apiFetch('/api/income-sources', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          type,
          amount,
          creditDay: Math.min(32, Math.max(1, creditDay)),
          accountId,
          startBs,
          notes: notes.trim(),
        }),
      });
    },
    onSuccess: () => {
      toast(t.app.saved);
      setDialogOpen(false);
      setEditingSource(null);
      invalidateAll();
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      apiFetch(`/api/income-sources/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      }),
    onSuccess: () => {
      toast(t.app.saved);
      invalidateAll();
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const restoreMonthMutation = useMutation({
    mutationFn: ({ id, ym }: { id: string; ym: BsYearMonth }) =>
      apiFetch(`/api/income-sources/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ restoreSkippedMonth: ym }),
      }),
    onSuccess: () => {
      toast(t.income.synced);
      invalidateAll();
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const deleteSourceMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/income-sources/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast(t.app.deleted);
      invalidateAll();
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const deleteTxMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/transactions/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast(t.app.deleted);
      invalidateAll();
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const openCreate = () => {
    setEditingSource(null);
    setName('');
    setType('salary');
    setAmount(null);
    setCreditDay(1);
    setAccountId(accounts[0]?._id ?? '');
    setStartMode('this');
    setNotes('');
    setDialogOpen(true);
  };

  const openEdit = (src: IncomeSourceItem) => {
    setEditingSource(src);
    setName(src.name);
    setType(src.type);
    setAmount(src.amount);
    setCreditDay(src.creditDay);
    setAccountId(src.accountId);
    setNotes(src.notes ?? '');
    setDialogOpen(true);
  };

  const typeLabel = (tp: IncomeSourceItem['type']) => {
    if (tp === 'salary') return t.income.typeSalary;
    if (tp === 'business') return t.income.typeBusiness;
    if (tp === 'freelance') return t.income.typeFreelance;
    if (tp === 'rent') return t.income.typeRent;
    return t.income.typeOther;
  };

  const moneyOpts = { symbol: prefs.currencySymbol, numerals: prefs.numerals };
  const sources = sourcesQ.data?.incomeSources ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-text">{t.income.title}</h1>
          <p className="text-xs text-muted mt-0.5">{t.income.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={() => syncMutation.mutate()}
            disabled={syncMutation.isPending}
          >
            <RefreshCw className={`h-4 w-4 ${syncMutation.isPending ? 'animate-spin' : ''}`} />
            {t.income.runCatchUp}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setEditingTx(null);
              setOneOffOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            {t.income.addOneOff}
          </Button>
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            {t.income.addSource}
          </Button>
        </div>
      </div>

      {sourcesQ.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 2 }).map((_, i) => (
            <Skeleton key={i} className="h-40 w-full" />
          ))}
        </div>
      ) : sources.length === 0 ? (
        <Card>
          <EmptyState
            icon={<TrendingUp className="h-5 w-5" />}
            title={t.income.emptyTitle}
            description={t.income.emptyDesc}
            action={
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" />
                {t.income.addSource}
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {sources.map((src) => {
            const acc = accountMap.get(src.accountId);
            return (
              <Card key={src._id} className="p-4 sm:p-5 space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-base font-semibold text-text">{src.name}</h2>
                      <Badge variant="neutral">{typeLabel(src.type)}</Badge>
                      <Badge variant={src.isActive ? 'success' : 'warning'}>
                        {src.isActive ? t.app.active : t.app.paused}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted tabular-nums">
                      {acc?.name ?? ''} · {t.income.creditDay.split(' ')[0]}:{' '}
                      {src.creditDay >= 32
                        ? t.income.lastDayOfMonth
                        : formatDigits(src.creditDay, prefs.numerals)}
                      {src.nextCreditDate && (
                        <>
                          {' · '}
                          {t.income.nextCreditDate}:{' '}
                          <span className="font-medium text-text">
                            {formatBs(src.nextCreditDate, {
                              numerals: prefs.numerals,
                              language: prefs.language,
                              style: 'short',
                            })}
                          </span>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    <p className="text-lg font-semibold text-success tabular-nums">
                      <span className="money-value">{formatNPR(src.amount, moneyOpts)}</span>
                    </p>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          toggleActiveMutation.mutate({ id: src._id, isActive: !src.isActive })
                        }
                        aria-label={src.isActive ? t.income.pause : t.income.resume}
                        title={src.isActive ? t.income.pause : t.income.resume}
                        className="flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:bg-surface-elevated hover:text-text"
                      >
                        {src.isActive ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(src)}
                        aria-label={t.app.edit}
                        className="flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:bg-surface-elevated hover:text-text"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(t.app.confirmDelete)) {
                            deleteSourceMutation.mutate(src._id);
                          }
                        }}
                        aria-label={t.app.delete}
                        className="flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:bg-danger-soft hover:text-danger"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Skipped months */}
                {src.skippedMonths.length > 0 && (
                  <div className="rounded-xl bg-warning-soft/50 p-3">
                    <p className="text-[11px] font-medium text-warning mb-2">
                      {t.income.skippedMonths}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {src.skippedMonths.map((sm) => (
                        <button
                          key={`${sm.y}-${sm.m}`}
                          type="button"
                          onClick={() =>
                            restoreMonthMutation.mutate({ id: src._id, ym: sm })
                          }
                          className="inline-flex items-center gap-1.5 rounded-full border border-warning/30 bg-surface px-2.5 py-1 text-xs font-medium text-text hover:bg-surface-elevated"
                        >
                          <span>
                            {formatBsYearMonth(sm, {
                              numerals: prefs.numerals,
                              language: prefs.language,
                            })}
                          </span>
                          <RotateCcw className="h-3 w-3 text-accent" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Auto-credit history */}
                <div className="border-t border-border pt-3">
                  <p className="text-xs font-medium text-muted mb-2">{t.income.history}</p>
                  {src.history.length === 0 ? (
                    <p className="text-xs text-muted">{t.income.noHistory}</p>
                  ) : (
                    <div className="divide-y divide-border">
                      {src.history.map((h) => (
                        <div
                          key={h._id}
                          className="flex items-center justify-between gap-2 py-2 text-xs"
                        >
                          <span className="text-text tabular-nums">
                            {formatBs(h.bs, {
                              numerals: prefs.numerals,
                              language: prefs.language,
                            })}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-success tabular-nums">
                              <span className="money-value">{formatNPR(h.amount, moneyOpts)}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTx({
                                  _id: h._id,
                                  type: 'income',
                                  amount: h.amount,
                                  bs: h.bs,
                                  accountId: h.accountId,
                                  toAccountId: null,
                                  categoryId: null,
                                  note: h.note,
                                  autoGenerated: true,
                                });
                                setOneOffOpen(true);
                              }}
                              aria-label={t.app.edit}
                              className="text-muted hover:text-text"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(t.transactions.deleteAutoWarning)) {
                                  deleteTxMutation.mutate(h._id);
                                }
                              }}
                              aria-label={t.app.delete}
                              className="text-muted hover:text-danger"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / edit income source dialog */}
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editingSource ? t.income.editSource : t.income.addSource}
        description={
          editingSource ? t.income.editAppliesFutureNote : t.income.immediateNote
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveSourceMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label>{t.income.sourceName}</Label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t.income.sourcePlaceholder}
              />
            </div>
            <div>
              <Label>{t.income.sourceType}</Label>
              <Select
                value={type}
                onChange={(e) => setType(e.target.value as IncomeSourceItem['type'])}
              >
                <option value="salary">{t.income.typeSalary}</option>
                <option value="business">{t.income.typeBusiness}</option>
                <option value="freelance">{t.income.typeFreelance}</option>
                <option value="rent">{t.income.typeRent}</option>
                <option value="other">{t.income.typeOther}</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label>{t.income.amount}</Label>
              <MoneyInput
                valuePaisa={amount}
                onChangePaisa={setAmount}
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
                value={creditDay}
                onChange={(e) => setCreditDay(Number(e.target.value))}
              />
            </div>
          </div>
          <p className="text-[11px] text-muted -mt-2">{t.income.creditDayHint}</p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label>{t.income.account}</Label>
              <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {accounts.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </div>
            {!editingSource && (
              <div>
                <Label>{t.income.startFrom}</Label>
                <Select
                  value={startMode}
                  onChange={(e) => setStartMode(e.target.value as 'this' | 'next')}
                >
                  <option value="this">{t.income.thisMonth}</option>
                  <option value="next">{t.income.nextMonth}</option>
                </Select>
              </div>
            )}
          </div>

          <div>
            <Label>
              {t.income.notes} ({t.app.optional})
            </Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={300}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setDialogOpen(false)}>
              {t.app.cancel}
            </Button>
            <Button type="submit" disabled={saveSourceMutation.isPending}>
              {t.app.save}
            </Button>
          </div>
        </form>
      </Dialog>

      <QuickAddSheet
        open={oneOffOpen}
        onClose={() => {
          setOneOffOpen(false);
          setEditingTx(null);
        }}
        defaultType="income"
        editing={editingTx}
      />
    </div>
  );
}
