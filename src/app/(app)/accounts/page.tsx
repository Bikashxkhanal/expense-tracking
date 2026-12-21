'use client';

import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Banknote, Landmark, Pencil, Plus, Smartphone, Trash2, Wallet } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input, Label, Select } from '@/components/ui/Input';
import { Badge, EmptyState, Skeleton, Switch } from '@/components/ui/Primitives';
import { Dialog } from '@/components/ui/Overlay';
import { MoneyInput } from '@/components/MoneyInput';
import { useToast } from '@/components/ui/Toast';
import { useApp, type ClientAccount } from '@/components/Providers';
import { apiFetch } from '@/lib/clientApi';
import { formatNPR } from '@/lib/money';
import { COLOR_PALETTE } from '@/lib/icons';

function accountIcon(type: ClientAccount['type']) {
  if (type === 'bank') return Landmark;
  if (type === 'wallet') return Smartphone;
  if (type === 'cash') return Banknote;
  return Wallet;
}

export default function AccountsPage() {
  const { prefs, t } = useApp();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [showArchived, setShowArchived] = React.useState(false);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ClientAccount | null>(null);

  const [name, setName] = React.useState('');
  const [type, setType] = React.useState<ClientAccount['type']>('cash');
  const [openingBalance, setOpeningBalance] = React.useState<number | null>(0);
  const [color, setColor] = React.useState<string>(COLOR_PALETTE[0]);

  const accountsQ = useQuery({
    queryKey: ['accounts', showArchived],
    queryFn: () =>
      apiFetch<{ accounts: ClientAccount[] }>(
        `/api/accounts?includeArchived=${showArchived}`
      ),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['accounts'] });
    queryClient.invalidateQueries({ queryKey: ['bootstrap'] });
    queryClient.invalidateQueries({ queryKey: ['analytics'] });
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: name.trim(),
        type,
        openingBalance: openingBalance ?? 0,
        color,
      };
      if (editing) {
        return apiFetch(`/api/accounts/${editing._id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return apiFetch('/api/accounts', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      toast(t.app.saved);
      setDialogOpen(false);
      setEditing(null);
      invalidateAll();
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const archiveMutation = useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) =>
      apiFetch(`/api/accounts/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ archived }),
      }),
    onSuccess: () => {
      toast(t.app.saved);
      invalidateAll();
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/accounts/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast(t.app.deleted);
      invalidateAll();
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const openCreate = () => {
    setEditing(null);
    setName('');
    setType('bank');
    setOpeningBalance(0);
    setColor(COLOR_PALETTE[0]);
    setDialogOpen(true);
  };

  const openEdit = (acc: ClientAccount) => {
    setEditing(acc);
    setName(acc.name);
    setType(acc.type);
    setOpeningBalance(acc.openingBalance);
    setColor(acc.color);
    setDialogOpen(true);
  };

  const accounts = accountsQ.data?.accounts ?? [];
  const totalBalance = accounts
    .filter((a) => !a.archived)
    .reduce((sum, a) => sum + a.balance, 0);
  const moneyOpts = { symbol: prefs.currencySymbol, numerals: prefs.numerals };

  const typeLabel = (tp: ClientAccount['type']) => {
    if (tp === 'bank') return t.accounts.typeBank;
    if (tp === 'wallet') return t.accounts.typeWallet;
    if (tp === 'cash') return t.accounts.typeCash;
    return t.accounts.typeOther;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-text">{t.accounts.title}</h1>
          <p className="text-xs text-muted mt-0.5">{t.accounts.subtitle}</p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          {t.accounts.addAccount}
        </Button>
      </div>

      {/* Total Balance card */}
      <Card className="p-5">
        <p className="text-xs font-medium text-muted">{t.accounts.totalBalance}</p>
        <p className="mt-1 text-3xl font-semibold tracking-tight text-text tabular-nums">
          <span className="money-value">{formatNPR(totalBalance, moneyOpts)}</span>
        </p>
        <p className="mt-1.5 text-[11px] text-muted">{t.accounts.balanceFormula}</p>
      </Card>

      <label className="inline-flex items-center gap-2 text-xs text-muted cursor-pointer">
        <Switch checked={showArchived} onCheckedChange={setShowArchived} />
        {t.accounts.showArchived}
      </label>

      {accountsQ.isLoading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-36 w-full" />
          ))}
        </div>
      ) : accounts.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Wallet className="h-5 w-5" />}
            title={t.accounts.emptyTitle}
            description={t.accounts.emptyDesc}
            action={
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" />
                {t.accounts.addAccount}
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {accounts.map((acc) => {
            const Icon = accountIcon(acc.type);
            const transferNet = acc.transfersIn - acc.transfersOut;
            return (
              <Card key={acc._id} className="p-4 flex flex-col justify-between gap-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-accent-foreground"
                      style={{ backgroundColor: acc.color }}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-text">{acc.name}</p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <Badge>{typeLabel(acc.type)}</Badge>
                        {acc.archived && <Badge variant="warning">{t.app.archived}</Badge>}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => openEdit(acc)}
                      aria-label={t.app.edit}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface-elevated hover:text-text"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        archiveMutation.mutate({ id: acc._id, archived: !acc.archived })
                      }
                      aria-label={acc.archived ? t.app.unarchive : t.app.archive}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface-elevated hover:text-text"
                    >
                      <Archive className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(t.app.confirmDelete)) {
                          deleteMutation.mutate(acc._id);
                        }
                      }}
                      aria-label={t.app.delete}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-danger-soft hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <p className="text-xl font-semibold text-text tabular-nums">
                    <span className="money-value">{formatNPR(acc.balance, moneyOpts)}</span>
                  </p>
                  <div className="mt-2 grid grid-cols-3 gap-2 border-t border-border pt-2.5 text-[11px] tabular-nums">
                    <div>
                      <p className="text-muted">{t.accounts.incomeTotal}</p>
                      <p className="font-medium text-success">
                        <span className="money-value">{formatNPR(acc.incomeTotal, { ...moneyOpts, compact: true, showSymbol: false })}</span>
                      </p>
                    </div>
                    <div>
                      <p className="text-muted">{t.accounts.expenseTotal}</p>
                      <p className="font-medium text-danger">
                        <span className="money-value">{formatNPR(acc.expenseTotal, { ...moneyOpts, compact: true, showSymbol: false })}</span>
                      </p>
                    </div>
                    <div>
                      <p className="text-muted">{t.accounts.transferNet}</p>
                      <p className="font-medium text-text">
                        <span className="money-value">{formatNPR(transferNet, {
                          ...moneyOpts,
                          compact: true,
                          showSymbol: false,
                          signed: true,
                        })}</span>
                      </p>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editing ? t.accounts.editAccount : t.accounts.addAccount}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <Label>{t.accounts.name}</Label>
            <Input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.accounts.namePlaceholder}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{t.accounts.type}</Label>
              <Select
                value={type}
                onChange={(e) => setType(e.target.value as ClientAccount['type'])}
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
                valuePaisa={openingBalance}
                onChangePaisa={setOpeningBalance}
                symbol={prefs.currencySymbol}
                numerals={prefs.numerals}
              />
            </div>
          </div>
          <div>
            <Label>{t.accounts.color}</Label>
            <div className="flex flex-wrap gap-2">
              {COLOR_PALETTE.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`h-8 w-8 rounded-full transition-transform ${
                    color === c ? 'scale-110 ring-2 ring-accent ring-offset-2 ring-offset-surface' : ''
                  }`}
                  style={{ backgroundColor: c }}
                  aria-label={c}
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setDialogOpen(false)}>
              {t.app.cancel}
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {t.app.save}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
