import { describe, it, expect } from 'vitest';
import {
  buildMonthSchedule,
  computeBudgetAllocation,
  getBudgetStatus,
  getDailyAllocation,
  getMonthAllocation,
  previewBudget,
} from '@/services/budget';
import { upsertBudgetSchema } from '@/lib/validators';
import { daysInBsMonth } from '@/lib/bsDate';

describe('services/budget allocation', () => {
  it('spreads monthlyLimit across 29, 30, 31, and 32-day BS months with exact remainder paisa', () => {
    const cases = [
      { y: 2081, m: 9, expectedDays: 29 }, // Poush 2081
      { y: 2081, m: 6, expectedDays: 30 }, // Ashwin 2081
      { y: 2081, m: 12, expectedDays: 31 }, // Chaitra 2081
      { y: 2081, m: 2, expectedDays: 32 }, // Jestha 2081
    ];

    for (const c of cases) {
      expect(daysInBsMonth(c.y, c.m)).toBe(c.expectedDays);
      const comp = computeBudgetAllocation(
        { monthlyLimit: 10000_00, dailyLimit: null, dayOverrides: [] },
        c.y,
        c.m
      );
      expect(comp.dailyAllocations.length).toBe(c.expectedDays);
      const sum = comp.dailyAllocations.reduce((a, b) => a + b, 0);
      expect(sum).toBe(10000_00);
      expect(comp.monthlyAllocated).toBe(10000_00);
      // Earliest days receive the extra 1 paisa remainder
      const rem = 10000_00 % c.expectedDays;
      const base = Math.floor(10000_00 / c.expectedDays);
      for (let i = 0; i < c.expectedDays; i++) {
        expect(comp.dailyAllocations[i]).toBe(base + (i < rem ? 1 : 0));
      }
    }
  });

  it('uses dailyLimit and sums it for monthly allocation when monthlyLimit is null', () => {
    const comp = computeBudgetAllocation(
      { monthlyLimit: null, dailyLimit: 500_00, dayOverrides: [] },
      2081,
      2 // 32 days
    );
    expect(comp.daysCount).toBe(32);
    expect(comp.monthlyAllocated).toBe(500_00 * 32);
    expect(comp.dailyExceedsMonthly).toBe(false);
  });

  it('applies dayOverrides with highest priority', () => {
    const comp = computeBudgetAllocation(
      {
        monthlyLimit: null,
        dailyLimit: 500_00,
        dayOverrides: [{ day: 10, amount: 3000_00 }],
      },
      2081,
      6 // 30 days
    );
    expect(comp.dailyAllocations[9]).toBe(3000_00); // day 10
    expect(comp.dailyAllocations[0]).toBe(500_00);
    expect(comp.monthlyAllocated).toBe(29 * 500_00 + 3000_00);
  });

  it('flags dailyExceedsMonthly warning when both are set and daily sum exceeds monthlyLimit', () => {
    const comp = computeBudgetAllocation(
      {
        monthlyLimit: 10000_00,
        dailyLimit: 500_00,
        dayOverrides: [],
      },
      2081,
      6 // 30 * 500 = 15,000 > 10,000
    );
    expect(comp.dailyExceedsMonthly).toBe(true);
    expect(comp.monthlyAllocated).toBe(10000_00);
    expect(comp.sumOfDailyAllocations).toBe(15000_00);
  });

  it('computes overspend statuses correctly', () => {
    expect(getBudgetStatus(1000, 799)).toBe('ok');
    expect(getBudgetStatus(1000, 800)).toBe('warning');
    expect(getBudgetStatus(1000, 1000)).toBe('warning');
    expect(getBudgetStatus(1000, 1001)).toBe('over');
    expect(getBudgetStatus(0, 0)).toBe('ok');
    expect(getBudgetStatus(0, 10)).toBe('over');
  });

  it('exports daily, monthly, schedule and preview helpers from the shared allocator', () => {
    const spec = { monthlyLimit: 10001, dailyLimit: null, dayOverrides: [{ day: 2, amount: 77 }] };
    const schedule = buildMonthSchedule(spec, 2081, 6);
    expect(getDailyAllocation(spec, 2081, 6, 2)).toBe(77);
    expect(getMonthAllocation(spec, 2081, 6)).toBe(10001);
    expect(previewBudget(spec, 2081, 6).dailyAllocations).toEqual(schedule.map((d) => d.amount));
    expect(schedule[1].isOverride).toBe(true);
  });

  it('validates overrides against the selected BS month and rejects duplicates or empty budgets', () => {
    const base = { categoryId: '507f1f77bcf86cd799439011', y: 2081, m: 6 };
    expect(upsertBudgetSchema.safeParse({ ...base, dailyLimit: -1 }).success).toBe(false);
    expect(upsertBudgetSchema.safeParse({ ...base, dayOverrides: [{ day: 31, amount: 1 }] }).success).toBe(false);
    expect(upsertBudgetSchema.safeParse({ ...base, dayOverrides: [{ day: 3, amount: 1 }, { day: 3, amount: 2 }] }).success).toBe(false);
    expect(upsertBudgetSchema.safeParse(base).success).toBe(false);
    expect(upsertBudgetSchema.safeParse({ ...base, monthlyLimit: 100, dayOverrides: [{ day: 30, amount: 20 }] }).success).toBe(true);
  });
});
