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
  income: number;
  balance: number;
  balanceBelowRemainingBudget: boolean;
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
  const { prefs, t, today } = useApp();
  const [visible, setVisible] = React.useState({ allocated: true, spent: true, balance: true });

  const data = React.useMemo(
    () =>
      points.map((p) => ({
        day: p.day,
        allocated: cumulative ? p.cumulativeAllocated : p.allocated,
        spent: cumulative ? p.cumulativeSpent : p.spent,
        rawAllocated: p.allocated,
        rawSpent: p.spent,
        overspent: cumulative ? p.cumulativeSpent > p.cumulativeAllocated : p.overspent,
        income: p.income,
        balance: p.balance,
        balanceBelowRemainingBudget: p.balanceBelowRemainingBudget,
        balanceActual: y === today.y && m === today.m && p.day > today.d ? null : p.balance,
        balanceProjection: y === today.y && m === today.m && p.day >= today.d ? p.balance : null,
      })),
    [points, cumulative, y, m, today]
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
    <div className="w-full" role="group" aria-label={t.dashboard.dailyChartTitle}>
      <div className="mb-2 flex flex-wrap gap-2" aria-label={t.dashboard.chartSeries}>
        {(['allocated','spent','balance'] as const).map((key) => <button key={key} type="button" aria-pressed={visible[key]} onClick={()=>setVisible(v=>({...v,[key]:!v[key]}))} className="min-h-10 rounded-full border border-border px-3 text-xs text-text">{key==='allocated'?t.dashboard.allocated:key==='spent'?t.dashboard.spent:t.dashboard.balanceWithMe}</button>)}
      </div>
      <div
        className="w-full overflow-x-auto overscroll-x-contain"
        role="region"
        aria-label={t.dashboard.dailyChartTitle}
        tabIndex={0}
      >
        <div className="h-[280px] w-full sm:h-[320px]">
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
          <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
          <XAxis
            dataKey="day"
            tickFormatter={(v) => formatDigits(v, prefs.numerals)}
            tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
            axisLine={{ stroke: 'var(--chart-grid)' }}
            tickLine={false}
            interval={Math.max(0, Math.ceil(points.length / 10) - 1)}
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
            tick={{ fontSize: 11, fill: 'var(--chart-axis)' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis yAxisId="balance" orientation="right" width={64} tickFormatter={(v) => formatNPR(Number(v), { compact: true, showSymbol: false, numerals: prefs.numerals, language: prefs.language })} tick={{ fontSize: 10, fill: 'var(--chart-axis)' }} axisLine={false} tickLine={false} />
          <ReferenceLine x={selectedDay} stroke="var(--accent)" strokeDasharray="3 3" strokeOpacity={0.6} />
          {data.some(row=>row.balance<0) && <ReferenceLine y={0} yAxisId="balance" stroke="var(--danger)" strokeDasharray="4 4"/>}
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
                      <span className="text-muted">{t.dashboard.balanceWithMe}</span>
                      <span className="font-medium text-success">{formatNPR(row.balance, { symbol: prefs.currencySymbol, numerals: prefs.numerals })}</span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-muted">{t.dashboard.spent}</span>
                      <span className={`font-medium ${row.overspent ? 'text-danger' : 'text-accent'}`}>
                        {formatNPR(row.spent, { symbol: prefs.currencySymbol, numerals: prefs.numerals })}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4"><span className="text-muted">{t.dashboard.income}</span><span className="font-medium text-success">{formatNPR(row.income,{symbol:prefs.currencySymbol,numerals:prefs.numerals})}</span></div>
                    <div className="flex items-center justify-between gap-4"><span className="text-muted">{t.dashboard.netBalance}</span><span className="font-medium text-text">{formatNPR(row.balance-row.spent,{symbol:prefs.currencySymbol,numerals:prefs.numerals})}</span></div>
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
                    {row.balanceBelowRemainingBudget && <p className="pt-1 text-danger">{t.dashboard.balanceBelowBudget}</p>}
                  </div>
                </div>
              );
            }}
          />
          <Line
            type="monotone"
            dataKey="allocated"
            hide={!visible.allocated}
            name={t.dashboard.allocated}
            stroke="var(--chart-axis)"
            strokeWidth={2}
            strokeDasharray="4 4"
            dot={false}
            activeDot={{ r: 4, fill: 'var(--chart-axis)' }}
          />
          <Line type="monotone" dataKey="balanceActual" name={t.dashboard.balanceWithMe} yAxisId="balance" hide={!visible.balance} stroke="var(--success)" strokeWidth={2} dot={(props: {cx?:number;cy?:number;payload?:{balanceBelowRemainingBudget:boolean};index?:number})=>props.cx===undefined||props.cy===undefined?<g key={props.index}/>:props.payload?.balanceBelowRemainingBudget?<circle key={props.index} cx={props.cx} cy={props.cy} r={4} fill="var(--danger)" stroke="var(--surface)" strokeWidth={1.5}/>:<g key={props.index}/>} activeDot={{ r: 4, fill: 'var(--success)' }} />
          <Line type="monotone" dataKey="balanceProjection" name={t.dashboard.projectedBalance} yAxisId="balance" hide={!visible.balance} stroke="var(--success)" strokeDasharray="5 4" strokeWidth={2} dot={false} activeDot={{ r: 4, fill: 'var(--success)' }} />
          <Line
            type="monotone"
            dataKey="spent"
            hide={!visible.spent}
            name={t.dashboard.spent}
            stroke="var(--accent)"
            strokeWidth={2.5}
            dot={renderDot}
            activeDot={{ r: 6, fill: 'var(--accent)' }}
          />
        </LineChart>
      </ResponsiveContainer>
      </div>
      </div>
    </div>
  );
}
