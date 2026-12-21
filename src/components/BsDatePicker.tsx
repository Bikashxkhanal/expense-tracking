'use client';

import * as React from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  WEEKDAY_NAMES_SHORT_EN,
  WEEKDAY_NAMES_SHORT_NE,
  addBsMonths,
  bsToAd,
  daysInBsMonth,
  formatAdShort,
  formatBs,
  formatDigits,
  getBsMonthName,
  getBsWeekday,
  getWeekdayOrder,
  isSameBsDate,
  todayBs,
  type BsDate,
} from '@/lib/bsDate';
import { useApp } from './Providers';
import { cn } from '@/lib/utils';

export function BsDatePicker({
  value,
  onChange,
  label,
  className,
}: {
  value: BsDate;
  onChange: (date: BsDate) => void;
  label?: string;
  className?: string;
}) {
  const { prefs, t } = useApp();
  const [open, setOpen] = React.useState(false);
  const [view, setView] = React.useState<{ y: number; m: number }>({
    y: value.y,
    m: value.m,
  });
  const containerRef = React.useRef<HTMLDivElement>(null);
  const today = React.useMemo(() => todayBs(), []);

  React.useEffect(() => {
    setView({ y: value.y, m: value.m });
  }, [value.y, value.m]);

  React.useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  const weekOrder = React.useMemo(
    () => getWeekdayOrder(prefs.weekStart),
    [prefs.weekStart]
  );
  const weekdayLabels =
    prefs.language === 'ne' ? WEEKDAY_NAMES_SHORT_NE : WEEKDAY_NAMES_SHORT_EN;

  const daysCount = daysInBsMonth(view.y, view.m);
  const firstWeekday = getBsWeekday({ y: view.y, m: view.m, d: 1 });
  const leadingBlanks = (firstWeekday - weekOrder[0] + 7) % 7;

  const adHelperText = React.useMemo(() => {
    try {
      return formatAdShort(bsToAd(value));
    } catch {
      return '';
    }
  }, [value]);

  const years = React.useMemo(() => {
    const arr: number[] = [];
    for (let y = BS_MIN_YEAR; y <= BS_MAX_YEAR; y++) arr.push(y);
    return arr;
  }, []);

  const canPrev = view.y > BS_MIN_YEAR || view.m > 1;
  const canNext = view.y < BS_MAX_YEAR || view.m < 12;

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      {label && <span className="block text-xs font-medium text-muted mb-1.5">{label}</span>}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex h-11 min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3.5 text-left text-sm text-text transition-colors hover:bg-surface-elevated/60"
      >
        <div className="flex flex-col leading-tight">
          <span className="font-medium tabular-nums">
            {formatBs(value, { numerals: prefs.numerals, language: prefs.language, style: 'long' })}
          </span>
          <span className="text-[11px] text-muted">
            {t.picker.adHelper}: {adHelperText}
          </span>
        </div>
        <CalendarIcon className="h-4 w-4 shrink-0 text-muted" />
      </button>

      {open && (
        <div className="absolute left-0 top-full z-50 mt-2 w-[308px] max-w-[92vw] rounded-2xl border border-border bg-surface p-3 shadow-xl">
          <div className="mb-2.5 flex items-center justify-between gap-1.5">
            <button
              type="button"
              disabled={!canPrev}
              onClick={() => setView((v) => addBsMonths(v, -1))}
              aria-label={t.picker.prevMonth}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-border text-text hover:bg-surface-elevated disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="flex flex-1 items-center gap-1.5">
              <select
                aria-label={t.picker.jumpMonth}
                value={view.m}
                onChange={(e) => setView((v) => ({ ...v, m: Number(e.target.value) }))}
                className="h-11 flex-1 rounded-lg border border-border bg-surface px-1.5 text-xs font-medium text-text"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    {getBsMonthName(m, prefs.language)}
                  </option>
                ))}
              </select>
              <select
                aria-label={t.picker.jumpYear}
                value={view.y}
                onChange={(e) => setView((v) => ({ ...v, y: Number(e.target.value) }))}
                className="h-11 w-[76px] rounded-lg border border-border bg-surface px-1.5 text-xs font-medium text-text tabular-nums"
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {formatDigits(y, prefs.numerals)}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={!canNext}
              onClick={() => setView((v) => addBsMonths(v, 1))}
              aria-label={t.picker.nextMonth}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-border text-text hover:bg-surface-elevated disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 mb-1">
            {weekOrder.map((wd) => (
              <div
                key={wd}
                className="text-center text-[11px] font-medium text-muted py-1"
              >
                {weekdayLabels[wd]}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: leadingBlanks }).map((_, i) => (
              <div key={`blank-${i}`} />
            ))}
            {Array.from({ length: daysCount }, (_, i) => i + 1).map((day) => {
              const candidate: BsDate = { y: view.y, m: view.m, d: day };
              const selected = isSameBsDate(candidate, value);
              const isToday = isSameBsDate(candidate, today);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => {
                    onChange(candidate);
                    setOpen(false);
                  }}
                  className={cn(
                    'flex h-11 w-full items-center justify-center rounded-lg text-xs font-medium transition-colors tabular-nums',
                    selected
                      ? 'bg-accent text-accent-foreground'
                      : isToday
                        ? 'border border-accent text-accent hover:bg-accent-soft'
                        : 'text-text hover:bg-surface-elevated'
                  )}
                >
                  {formatDigits(day, prefs.numerals)}
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 flex items-center justify-between border-t border-border pt-2">
            <span className="text-[11px] text-muted">
              {t.picker.adHelper}: {adHelperText}
            </span>
            <button
              type="button"
              onClick={() => {
                onChange(today);
                setView({ y: today.y, m: today.m });
                setOpen(false);
              }}
              className="rounded-lg px-2.5 py-1 text-xs font-medium text-accent hover:bg-accent-soft"
            >
              {t.app.today}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
