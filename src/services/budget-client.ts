import { daysInBsMonth } from '@/lib/bsDate';

export interface BudgetDayOverride {
  day: number;
  amount: number;
}

export interface BudgetSpec {
  monthlyLimit: number | null;
  dailyLimit: number | null;
  dayOverrides: BudgetDayOverride[];
}

export interface BudgetComputation {
  daysCount: number;
  dailyAllocations: number[];
  sumOfDailyAllocations: number;
  monthlyAllocated: number;
  dailyExceedsMonthly: boolean;
  baseDailySpread: number;
}

export type BudgetStatus = 'ok' | 'warning' | 'over';

export function getBudgetStatus(allocatedPaisa: number, spentPaisa: number): BudgetStatus {
  if (allocatedPaisa <= 0) return spentPaisa > 0 ? 'over' : 'ok';
  if (spentPaisa > allocatedPaisa) return 'over';
  return spentPaisa / allocatedPaisa >= 0.8 ? 'warning' : 'ok';
}

export function computeBudgetAllocation(spec: BudgetSpec, y: number, m: number): BudgetComputation {
  const daysCount = daysInBsMonth(y, m);
  const overrideMap = new Map<number, number>();
  for (const ov of spec.dayOverrides ?? []) {
    if (ov.day >= 1 && ov.day <= daysCount) {
      overrideMap.set(ov.day, Math.max(0, Math.round(ov.amount)));
    }
  }

  const hasMonthly = spec.monthlyLimit !== null && spec.monthlyLimit !== undefined;
  const hasDaily = spec.dailyLimit !== null && spec.dailyLimit !== undefined;
  const monthlyVal = hasMonthly ? Math.max(0, Math.round(spec.monthlyLimit!)) : 0;
  const dailyVal = hasDaily ? Math.max(0, Math.round(spec.dailyLimit!)) : 0;

  const baseSpread = hasMonthly ? Math.floor(monthlyVal / daysCount) : 0;
  const remainder = hasMonthly ? monthlyVal % daysCount : 0;

  const dailyAllocations: number[] = [];
  let sumDaily = 0;

  for (let d = 1; d <= daysCount; d++) {
    let amount = 0;
    if (overrideMap.has(d)) {
      amount = overrideMap.get(d)!;
    } else if (hasDaily) {
      amount = dailyVal;
    } else if (hasMonthly) {
      amount = baseSpread + (d <= remainder ? 1 : 0);
    }
    dailyAllocations.push(amount);
    sumDaily += amount;
  }

  return {
    daysCount,
    dailyAllocations,
    sumOfDailyAllocations: sumDaily,
    monthlyAllocated: hasMonthly ? monthlyVal : sumDaily,
    dailyExceedsMonthly: hasMonthly && hasDaily && sumDaily > monthlyVal,
    baseDailySpread: hasDaily ? dailyVal : baseSpread,
  };
}

export function getDailyAllocation(spec: BudgetSpec, y: number, m: number, d: number): number {
  if (!Number.isInteger(d) || d < 1) return 0;
  return computeBudgetAllocation(spec, y, m).dailyAllocations[d - 1] ?? 0;
}

export function getMonthAllocation(spec: BudgetSpec, y: number, m: number): number {
  return computeBudgetAllocation(spec, y, m).monthlyAllocated;
}

export function buildMonthSchedule(
  spec: BudgetSpec,
  y: number,
  m: number
): { day: number; amount: number; isOverride: boolean }[] {
  const computation = computeBudgetAllocation(spec, y, m);
  const overrideDays = new Set((spec.dayOverrides ?? []).map((item) => item.day));
  return computation.dailyAllocations.map((amount, index) => ({
    day: index + 1,
    amount,
    isOverride: overrideDays.has(index + 1),
  }));
}

export function previewBudget(spec: BudgetSpec, y: number, m: number): BudgetComputation {
  return computeBudgetAllocation(spec, y, m);
}
