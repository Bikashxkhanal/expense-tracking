import { describe, expect, it } from 'vitest';
import { computeAccountBalance, sumHoldings } from '@/services/balance';

describe('balance formulas in integer paisa', () => {
  it('combines opening balance, activity, and transfers per account', () => {
    expect(computeAccountBalance({ openingBalance: 10_000, income: 5_000, expense: 2_500, transfersIn: 1_500, transfersOut: 3_000 })).toBe(11_000);
  });
  it('keeps own-account transfers neutral in total holdings', () => {
    expect(sumHoldings([
      { openingBalance: 10_000, income: 0, expense: 0, transfersIn: 4_000, transfersOut: 4_000 },
      { openingBalance: 2_000, income: 0, expense: 0, transfersIn: 0, transfersOut: 0 },
    ])).toBe(12_000);
  });
  it('supports negative balances', () => {
    expect(computeAccountBalance({ openingBalance: 0, income: 100, expense: 300, transfersIn: 0, transfersOut: 0 })).toBe(-200);
  });
});
