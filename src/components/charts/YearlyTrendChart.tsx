'use client';

import * as React from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { formatBsYearMonth, getBsMonthName } from '@/lib/bsDate';
import { formatNPR } from '@/lib/money';
import { useApp } from '@/components/Providers';

export interface MonthlyTrendPoint {
  m: number;
  income: number;
  allocated: number;
  spent: number;
}

export function YearlyTrendChart({
  y,
  points,
  showIncome,
  selectedMonth,
  onSelectMonth,
}: {
  y: number;
  points: MonthlyTrendPoint[];
  showIncome: boolean;
  selectedMonth?: number;
  onSelectMonth?: (m: number) => void;
}) {
  const { prefs, t } = useApp();

  const data = React.useMemo(
    () =>
      points.map((p) => ({
        ...p,
        label: getBsMonthName(p.m, prefs.language, true),
      })),
    [points, prefs.language]
  );

  return (
    <div className="h-[260px] w-full sm:h-[280px]" role="img" aria-label={t.dashboard.yearViewTitle}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 4 }} barGap={2}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
            axisLine={{ stroke: 'var(--chart-grid)' }}
            tickLine={false}
          />
          <YAxis
            width={58}
            tickFormatter={(v) =>
              formatNPR(Number(v), {
                compact: true,
                showSymbol: false,
                numerals: prefs.numerals,
                language: prefs.language,
              })
            }
            tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ fill: 'var(--surface-elevated)', opacity: 0.6 }}
            content={({ active, payload }) => {
              if (!active || !payload || payload.length === 0) return null;
              const row = payload[0].payload as MonthlyTrendPoint;
              return (
                <div className="rounded-xl border border-border bg-surface p-3 text-xs shadow-lg">
                  <p className="font-semibold text-text mb-1.5">
                    {formatBsYearMonth({ y, m: row.m }, { numerals: prefs.numerals, language: prefs.language })}
                  </p>
                  <div className="space-y-1 tabular-nums">
                    {showIncome && (
                      <div className="flex justify-between gap-4">
                        <span className="text-muted">{t.dashboard.income}</span>
                        <span className="font-medium text-success">
                          {formatNPR(row.income, { symbol: prefs.currencySymbol, numerals: prefs.numerals })}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between gap-4">
                      <span className="text-muted">{t.dashboard.allocated}</span>
                      <span className="font-medium text-text">
                        {formatNPR(row.allocated, { symbol: prefs.currencySymbol, numerals: prefs.numerals })}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-muted">{t.dashboard.spent}</span>
                      <span className="font-medium text-accent">
                        {formatNPR(row.spent, { symbol: prefs.currencySymbol, numerals: prefs.numerals })}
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
            radius={[5, 5, 0, 0]}
            maxBarSize={22}
            onClick={(entry) => onSelectMonth?.(Number(entry.m))}
            style={{ cursor: onSelectMonth ? 'pointer' : 'default' }}
          />
          <Bar
            dataKey="spent"
            name={t.dashboard.spent}
            fill={selectedMonth ? 'var(--accent)' : 'var(--accent)'}
            radius={[5, 5, 0, 0]}
            maxBarSize={22}
            onClick={(entry) => onSelectMonth?.(Number(entry.m))}
            style={{ cursor: onSelectMonth ? 'pointer' : 'default' }}
          />
          {showIncome && (
            <Line
              type="monotone"
              dataKey="income"
              name={t.dashboard.income}
              stroke="var(--success)"
              strokeWidth={2}
              dot={{ r: 3, fill: 'var(--success)' }}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
