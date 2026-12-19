'use client';

import * as React from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { formatBs, formatDigits } from '@/lib/bsDate';
import { formatNPR } from '@/lib/money';
import { useApp } from '@/components/Providers';

export interface DailyPoint {
  day: number;
  allocated: number;
  spent: number;
  cumulativeAllocated: number;
  cumulativeSpent: number;
  overspent: boolean;
}

export function DailyLineChart({
  y,
  m,
  points,
  cumulative,
  selectedDay,
  onSelectDay,
}: {
  y: number;
  m: number;
  points: DailyPoint[];
  cumulative: boolean;
  selectedDay: number;
  onSelectDay: (day: number) => void;
}) {
  const { prefs, t } = useApp();

  const data = React.useMemo(
    () =>
      points.map((p) => ({
        day: p.day,
        allocated: cumulative ? p.cumulativeAllocated : p.allocated,
        spent: cumulative ? p.cumulativeSpent : p.spent,
        rawAllocated: p.allocated,
        rawSpent: p.spent,
        overspent: cumulative ? p.cumulativeSpent > p.cumulativeAllocated : p.overspent,
      })),
    [points, cumulative]
  );

  const renderDot = (dotProps: {
    cx?: number;
    cy?: number;
    payload?: { day: number; overspent: boolean };
    index?: number;
  }) => {
    const { cx, cy, payload } = dotProps;
    if (cx === undefined || cy === undefined || !payload) return <g key={dotProps.index} />;
    const isSelected = payload.day === selectedDay;
    if (payload.overspent) {
      return (
        <circle
          key={`dot-${payload.day}`}
          cx={cx}
          cy={cy}
          r={isSelected ? 6 : 4}
          fill="var(--danger)"
          stroke="var(--surface)"
          strokeWidth={1.5}
          style={{ cursor: 'pointer' }}
        />
      );
    }
    if (isSelected) {
      return (
        <circle
          key={`dot-${payload.day}`}
          cx={cx}
          cy={cy}
          r={5}
          fill="var(--accent)"
          stroke="var(--surface)"
          strokeWidth={2}
          style={{ cursor: 'pointer' }}
        />
      );
    }
    return <g key={`dot-${payload.day}`} />;
  };

  return (
    <div className="h-[260px] w-full sm:h-[300px]" role="img" aria-label={t.dashboard.dailyChartTitle}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={data}
          margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
          onClick={(state) => {
            if (state && state.activeLabel !== undefined) {
              const d = Number(state.activeLabel);
              if (Number.isInteger(d)) onSelectDay(d);
            }
          }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="day"
            tickFormatter={(v) => formatDigits(v, prefs.numerals)}
            tick={{ fontSize: 11, fill: 'var(--muted)' }}
            axisLine={{ stroke: 'var(--border)' }}
            tickLine={false}
          />
          <YAxis
            width={62}
            tickFormatter={(v) =>
              formatNPR(Number(v), {
                compact: true,
                showSymbol: false,
                numerals: prefs.numerals,
                language: prefs.language,
              })
            }
            tick={{ fontSize: 11, fill: 'var(--muted)' }}
            axisLine={false}
            tickLine={false}
          />
          <ReferenceLine x={selectedDay} stroke="var(--accent)" strokeDasharray="3 3" strokeOpacity={0.6} />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload || payload.length === 0) return null;
              const row = payload[0].payload as (typeof data)[number];
              const diff = row.allocated - row.spent;
              return (
                <div className="rounded-xl border border-border bg-surface p-3 text-xs shadow-lg">
                  <p className="font-semibold text-text mb-1.5">
                    {formatBs({ y, m, d: row.day }, { numerals: prefs.numerals, language: prefs.language })}
                  </p>
                  <div className="space-y-1 tabular-nums">
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-muted">{t.dashboard.allocated}</span>
                      <span className="font-medium text-text">
                        {formatNPR(row.allocated, { symbol: prefs.currencySymbol, numerals: prefs.numerals })}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-muted">{t.dashboard.spent}</span>
                      <span className={`font-medium ${row.overspent ? 'text-danger' : 'text-accent'}`}>
                        {formatNPR(row.spent, { symbol: prefs.currencySymbol, numerals: prefs.numerals })}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4 border-t border-border pt-1">
                      <span className="text-muted">{t.dashboard.difference}</span>
                      <span className={`font-semibold ${diff < 0 ? 'text-danger' : 'text-success'}`}>
                        {formatNPR(diff, {
                          symbol: prefs.currencySymbol,
                          numerals: prefs.numerals,
                          signed: true,
                        })}
                      </span>
                    </div>
                  </div>
                </div>
              );
            }}
          />
          <Line
            type="monotone"
            dataKey="allocated"
            name={t.dashboard.allocated}
            stroke="var(--muted)"
            strokeWidth={2}
            strokeDasharray="4 4"
            dot={false}
            activeDot={{ r: 4, fill: 'var(--muted)' }}
          />
          <Line
            type="monotone"
            dataKey="spent"
            name={t.dashboard.spent}
            stroke="var(--accent)"
            strokeWidth={2.5}
            dot={renderDot}
            activeDot={{ r: 6, fill: 'var(--accent)' }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
