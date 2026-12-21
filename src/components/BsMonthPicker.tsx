'use client';

import * as React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  addBsMonths,
  formatBsYearMonth,
  type BsYearMonth,
} from '@/lib/bsDate';
import { useApp } from './Providers';
import { cn } from '@/lib/utils';

export function BsMonthPicker({
  value,
  onChange,
  className,
}: {
  value: BsYearMonth;
  onChange: (ym: BsYearMonth) => void;
  className?: string;
}) {
  const { prefs, t } = useApp();
  const canPrev = value.y > BS_MIN_YEAR || value.m > 1;
  const canNext = value.y < BS_MAX_YEAR || value.m < 12;

  return (
    <div
      className={cn(
        'inline-flex items-center rounded-xl border border-border bg-surface h-11 min-h-[44px] px-1',
        className
      )}
    >
      <button
        type="button"
        disabled={!canPrev}
        onClick={() => onChange(addBsMonths(value, -1))}
        aria-label={t.picker.prevMonth}
        className="flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:bg-surface-elevated hover:text-text disabled:opacity-40"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      <span className="min-w-[132px] px-2 text-center text-sm font-semibold text-text tabular-nums">
        {formatBsYearMonth(value, { numerals: prefs.numerals, language: prefs.language })}
      </span>
      <button
        type="button"
        disabled={!canNext}
        onClick={() => onChange(addBsMonths(value, 1))}
        aria-label={t.picker.nextMonth}
        className="flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:bg-surface-elevated hover:text-text disabled:opacity-40"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}
