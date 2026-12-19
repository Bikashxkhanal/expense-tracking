import { describe, it, expect } from 'vitest';
import {
  formatLiveAmountInput,
  formatNPR,
  groupNepaliDigits,
  parseMoney,
} from '@/lib/money';

describe('lib/money', () => {
  it('groups digits using Nepali lakh/crore format', () => {
    expect(groupNepaliDigits('999')).toBe('999');
    expect(groupNepaliDigits('1234')).toBe('1,234');
    expect(groupNepaliDigits('123456')).toBe('1,23,456');
    expect(groupNepaliDigits('1234567')).toBe('12,34,567');
    expect(groupNepaliDigits('123456789')).toBe('12,34,56,789');
  });

  it('formats NPR with symbol styles and Devanagari numerals', () => {
    expect(formatNPR(123456750, { symbol: 'Rs.' })).toBe('Rs. 12,34,567.50');
    expect(formatNPR(123456700, { symbol: 'NPR' })).toBe('NPR 12,34,567');
    expect(formatNPR(123456700, { symbol: 'रू', numerals: 'devanagari' })).toBe(
      'रू १२,३४,५६७'
    );
    expect(formatNPR(-50025, { symbol: 'Rs.' })).toBe('-Rs. 500.25');
  });

  it('supports compact lakh/crore formatting for chart axes', () => {
    expect(formatNPR(120_000_00, { compact: true, language: 'en', showSymbol: false })).toBe(
      '1.2 Lakh'
    );
    expect(
      formatNPR(120_000_00, {
        compact: true,
        language: 'ne',
        numerals: 'devanagari',
        showSymbol: false,
      })
    ).toBe('१.२ लाख');
    expect(formatNPR(35_000_000_00, { compact: true, language: 'en', showSymbol: false })).toBe(
      '3.5 Cr'
    );
    expect(
      formatNPR(35_000_000_00, {
        compact: true,
        language: 'ne',
        numerals: 'devanagari',
        showSymbol: false,
      })
    ).toBe('३.५ करोड');
  });

  it('parses Latin and Devanagari digits cleanly into integer paisa', () => {
    expect(parseMoney('12,34,567.50')).toBe(123456750);
    expect(parseMoney('रू १२,३४,५६७.५०')).toBe(123456750);
    expect(parseMoney('Rs. 500')).toBe(50000);
    expect(parseMoney('NPR १,०००.२५')).toBe(100025);
    expect(parseMoney('')).toBeNull();
    expect(parseMoney('abc')).toBeNull();
  });

  it('formats live amount input as user types', () => {
    expect(formatLiveAmountInput('1234567')).toBe('12,34,567');
    expect(formatLiveAmountInput('१२३४५६.५')).toBe('1,23,456.5');
    expect(formatLiveAmountInput('123456.5', 'devanagari')).toBe('१,२३,४५६.५');
  });
});
