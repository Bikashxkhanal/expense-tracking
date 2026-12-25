'use client';

import * as React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import { formatNPR } from '@/lib/money';
import { useApp } from '@/components/Providers';

export interface CategoryBarItem {
  categoryId: string;
  name: string;
  nameNe: string;
  color: string;
  allocated: number;
  spent: number;
  status: 'ok' | 'warning' | 'over';
}

export function CategoryBarChart({
  items,
  selectedCategoryId,
  onSelectCategory,
  height = 260,
}: {
  items: CategoryBarItem[];
  selectedCategoryId?: string | null;
  onSelectCategory?: (categoryId: string) => void;
  height?: number;
}) {
  const { prefs, t, getCategoryLabel } = useApp();

  const data = React.useMemo(
    () =>
      items.map((it) => ({
        ...it,
        label: getCategoryLabel(it),
      })),
    [items, getCategoryLabel]
  );

  const getSpentBarColor = (item: CategoryBarItem) => {
    if (item.status === 'over') return 'var(--danger)';
    if (item.status === 'warning') return 'var(--warning)';
    return item.color || 'var(--accent)';
  };

  return (
    <div
      className="w-full min-w-0"
      role="region"
      aria-label={t.dashboard.categoryMonthTitle}
      tabIndex={0}
    >
      <div style={{ height: Math.max(height, data.length * 42 + 56) }} role="img">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 12, left: 0, bottom: 4 }} barGap={4}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
          <XAxis
            type="number"
            tickFormatter={(v) => formatNPR(Number(v), { compact: true, showSymbol: false, numerals: prefs.numerals, language: prefs.language })}
            tick={{ fontSize: 10, fill: 'var(--chart-axis)' }}
            axisLine={{ stroke: 'var(--chart-grid)' }}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={96}
            tick={{ fontSize: 10, fill: 'var(--chart-axis)' }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(label) => String(label).length > 15 ? `${String(label).slice(0, 14)}…` : String(label)}
          />
          <Tooltip
            cursor={{ fill: 'var(--surface-elevated)', opacity: 0.6 }}
            content={({ active, payload }) => {
              if (!active || !payload || payload.length === 0) return null;
              const row = payload[0].payload as CategoryBarItem & { label: string };
              const diff = row.allocated - row.spent;
              return (
                <div className="rounded-xl border border-border bg-surface p-3 text-xs shadow-lg">
                  <div className="flex items-center gap-2 mb-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: row.color }}
                    />
                    <span className="font-semibold text-text">{row.label}</span>
                  </div>
                  <div className="space-y-1 tabular-nums">
                    <div className="flex justify-between gap-4">
                      <span className="text-muted">{t.dashboard.allocated}</span>
                      <span className="font-medium text-text">
                        {formatNPR(row.allocated, { symbol: prefs.currencySymbol, numerals: prefs.numerals })}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-muted">{t.dashboard.spent}</span>
                      <span
                        className="font-medium"
                        style={{ color: getSpentBarColor(row) }}
                      >
                        {formatNPR(row.spent, { symbol: prefs.currencySymbol, numerals: prefs.numerals })}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4 border-t border-border pt-1">
                      <span className="text-muted">{t.categories.remaining}</span>
                      <span className={`font-semibold ${diff < 0 ? 'text-danger' : 'text-success'}`}>
                        {formatNPR(diff, {
                          symbol: prefs.currencySymbol,
                          numerals: prefs.numerals,
                        })}
                      </span>
                    </div>
                  </div>
                </div>
              );
            }}
          />
          <Bar
            dataKey="allocated"
            name={t.dashboard.allocated}
            fill="var(--chart-grid)"
            radius={[0, 6, 6, 0]}
            maxBarSize={32}
            onClick={(entry) => onSelectCategory?.(String(entry.categoryId))}
            style={{ cursor: onSelectCategory ? 'pointer' : 'default' }}
          />
          <Bar
            dataKey="spent"
            name={t.dashboard.spent}
            radius={[0, 6, 6, 0]}
            maxBarSize={32}
            onClick={(entry) => onSelectCategory?.(String(entry.categoryId))}
            style={{ cursor: onSelectCategory ? 'pointer' : 'default' }}
          >
            {data.map((entry) => (
              <Cell
                key={entry.categoryId}
                fill={getSpentBarColor(entry)}
                fillOpacity={
                  !selectedCategoryId || selectedCategoryId === entry.categoryId ? 1 : 0.35
                }
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      </div>
    </div>
  );
}
