import { describe, it, expect } from 'vitest';
import {
  BS_MAX_YEAR,
  BS_MIN_YEAR,
  BsDateRangeError,
  adToBs,
  addBsDays,
  addBsMonths,
  bsToAd,
  clampBsDay,
  daysInBsMonth,
  formatAdIso,
  formatBs,
  isValidBs,
  todayBs,
} from '@/lib/bsDate';

describe('lib/bsDate', () => {
  it('converts known BS/AD dates accurately', () => {
    // 2081-01-01 BS = 2024-04-13 AD
    const ad2081 = bsToAd({ y: 2081, m: 1, d: 1 });
    expect(formatAdIso(ad2081)).toBe('2024-04-13');
    expect(adToBs(ad2081)).toEqual({ y: 2081, m: 1, d: 1 });

    // 2083-09-04 BS = 2026-12-19 AD
    const ad2083 = bsToAd({ y: 2083, m: 9, d: 4 });
    expect(formatAdIso(ad2083)).toBe('2026-12-19');
    expect(adToBs(ad2083)).toEqual({ y: 2083, m: 9, d: 4 });
  });

  it('respects Asia/Kathmandu (UTC+5:45) day boundaries', () => {
    // 2024-04-12 18:14:59Z = 2024-04-12 23:59:59 NPT (2080-12-30 BS)
    const beforeMidnightNpt = new Date('2024-04-12T18:14:59Z');
    // 2024-04-12 18:15:00Z = 2024-04-13 00:00:00 NPT (2081-01-01 BS)
    const atMidnightNpt = new Date('2024-04-12T18:15:00Z');

    expect(adToBs(beforeMidnightNpt)).toEqual({ y: 2080, m: 12, d: 30 });
    expect(adToBs(atMidnightNpt)).toEqual({ y: 2081, m: 1, d: 1 });
    expect(todayBs(atMidnightNpt)).toEqual({ y: 2081, m: 1, d: 1 });
  });

  it('returns variable month lengths between 29 and 32 days', () => {
    expect(daysInBsMonth(2081, 2)).toBe(32); // Jestha 2081
    expect(daysInBsMonth(2081, 9)).toBe(29); // Poush 2081
    expect(daysInBsMonth(2081, 12)).toBe(31); // Chaitra 2081
    expect(daysInBsMonth(2082, 3)).toBe(32); // Ashadh 2082
    expect(daysInBsMonth(2082, 8)).toBe(29); // Mangsir 2082

    for (let y = 2075; y <= 2085; y++) {
      for (let m = 1; m <= 12; m++) {
        const days = daysInBsMonth(y, m);
        expect(days).toBeGreaterThanOrEqual(29);
        expect(days).toBeLessThanOrEqual(32);
      }
    }
  });

  it('round-trips every month start and end across BS 2078–2084', () => {
    for (let y = 2078; y <= 2084; y++) {
      for (let m = 1; m <= 12; m++) {
        const first = { y, m, d: 1 };
        const last = { y, m, d: daysInBsMonth(y, m) };
        expect(adToBs(bsToAd(first))).toEqual(first);
        expect(adToBs(bsToAd(last))).toEqual(last);
      }
    }
  });

  it('handles addBsMonths, addBsDays, and clampBsDay', () => {
    expect(addBsMonths({ y: 2081, m: 12 }, 1)).toEqual({ y: 2082, m: 1 });
    expect(addBsMonths({ y: 2082, m: 1 }, -1)).toEqual({ y: 2081, m: 12 });
    expect(addBsDays({ y: 2080, m: 12, d: 30 }, 1)).toEqual({ y: 2081, m: 1, d: 1 });
    expect(clampBsDay(2081, 9, 32)).toBe(29); // Poush 2081 has 29 days
    expect(clampBsDay(2081, 2, 32)).toBe(32); // Jestha 2081 has 32 days
    expect(clampBsDay(2081, 9, 31)).toBe(29);
  });

  it('formats BS dates in English and Nepali with Latin/Devanagari numerals', () => {
    const d = { y: 2081, m: 1, d: 1 };
    expect(formatBs(d, { language: 'en', numerals: 'latin', style: 'long' })).toBe('1 Baisakh 2081');
    expect(formatBs(d, { language: 'ne', numerals: 'devanagari', style: 'long' })).toBe(
      '१ बैशाख २०८१'
    );
    expect(formatBs(d, { language: 'en', numerals: 'latin', style: 'numeric' })).toBe('2081-01-01');
  });

  it('validates and throws BsDateRangeError for out-of-range dates', () => {
    expect(isValidBs({ y: 2081, m: 9, d: 30 })).toBe(false); // Poush 2081 has 29 days
    expect(isValidBs({ y: BS_MIN_YEAR - 1, m: 1, d: 1 })).toBe(false);
    expect(isValidBs({ y: BS_MAX_YEAR + 1, m: 1, d: 1 })).toBe(false);

    expect(() => daysInBsMonth(BS_MIN_YEAR - 1, 1)).toThrow(BsDateRangeError);
    expect(() => bsToAd({ y: BS_MAX_YEAR + 1, m: 1, d: 1 })).toThrow(BsDateRangeError);
    expect(() => bsToAd({ y: 2081, m: 9, d: 30 })).toThrow(BsDateRangeError);
    expect(() => adToBs(new Date('1900-01-01T00:00:00Z'))).toThrow(BsDateRangeError);
  });
});
