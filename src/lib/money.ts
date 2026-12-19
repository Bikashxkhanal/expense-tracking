import { formatDigits, toLatinDigits } from './bsDate';

export type CurrencySymbol = 'रू' | 'Rs.' | 'NPR';
export type NumeralSystem = 'latin' | 'devanagari';

export interface FormatNPROptions {
  symbol?: CurrencySymbol;
  numerals?: NumeralSystem;
  showSymbol?: boolean;
  showDecimals?: boolean; // undefined = show only when non-zero paisa, true = always, false = never
  compact?: boolean;
  language?: 'en' | 'ne';
  signed?: boolean; // prefix '+' for positive numbers
}

/**
 * Group integer digits using Nepali/South Asian numbering system:
 * last 3 digits, then pairs of 2 digits (e.g., 12,34,567).
 */
export function groupNepaliDigits(integerStr: string): string {
  const digits = integerStr.replace(/^0+(?=\d)/, '');
  if (digits.length <= 3) return digits;
  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3);
  const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${groupedRest},${lastThree}`;
}

function formatCompactNumber(
  absPaisa: number,
  language: 'en' | 'ne'
): string {
  const rupees = absPaisa / 100;
  const trim = (val: number) => {
    const fixed = val >= 100 ? val.toFixed(0) : val.toFixed(1);
    return fixed.endsWith('.0') ? fixed.slice(0, -2) : fixed;
  };

  if (rupees >= 10_000_000) {
    // 1 Crore = 1,00,00,000
    const cr = rupees / 10_000_000;
    return language === 'ne' ? `${trim(cr)} करोड` : `${trim(cr)} Cr`;
  }
  if (rupees >= 100_000) {
    // 1 Lakh = 1,00,000
    const lakh = rupees / 100_000;
    return language === 'ne' ? `${trim(lakh)} लाख` : `${trim(lakh)} Lakh`;
  }
  if (rupees >= 1_000) {
    const k = rupees / 1_000;
    return language === 'ne' ? `${trim(k)} हजार` : `${trim(k)}k`;
  }
  return trim(rupees);
}

/**
 * Format integer paisa as NPR with Nepali lakh/crore grouping.
 */
export function formatNPR(paisa: number, options: FormatNPROptions = {}): string {
  const {
    symbol = 'Rs.',
    numerals = 'latin',
    showSymbol = true,
    showDecimals,
    compact = false,
    language = numerals === 'devanagari' ? 'ne' : 'en',
    signed = false,
  } = options;

  const safePaisa = Number.isFinite(paisa) ? Math.round(paisa) : 0;
  const isNegative = safePaisa < 0;
  const absPaisa = Math.abs(safePaisa);
  const sign = isNegative ? '-' : signed && safePaisa > 0 ? '+' : '';

  if (compact) {
    const compactBody = formatDigits(formatCompactNumber(absPaisa, language), numerals);
    if (!showSymbol) return `${sign}${compactBody}`;
    const prefix = symbol === 'रू' ? 'रू' : `${symbol} `;
    return `${sign}${prefix}${compactBody}`;
  }

  const wholeRupees = Math.floor(absPaisa / 100);
  const remPaisa = absPaisa % 100;
  const grouped = groupNepaliDigits(String(wholeRupees));

  const includeDecimals =
    showDecimals === true || (showDecimals === undefined && remPaisa > 0);
  const decimalPart = includeDecimals ? `.${String(remPaisa).padStart(2, '0')}` : '';
  const body = formatDigits(`${grouped}${decimalPart}`, numerals);

  if (!showSymbol) return `${sign}${body}`;
  const prefix = symbol === 'रू' ? 'रू ' : `${symbol} `;
  return `${sign}${prefix}${body}`;
}

/**
 * Format a live numeric input string (rupees) with Nepali grouping as the user types.
 * Accepts Latin or Devanagari digits and strips currency symbols/commas.
 */
export function formatLiveAmountInput(
  rawInput: string,
  numerals: NumeralSystem = 'latin'
): string {
  const normalized = toLatinDigits(rawInput).replace(/[^\d.]/g, '');
  if (!normalized) return '';
  const parts = normalized.split('.');
  const intRaw = parts[0] ?? '';
  const hasDot = parts.length > 1;
  const decRaw = parts.slice(1).join('').slice(0, 2);

  const groupedInt = intRaw ? groupNepaliDigits(intRaw) : hasDot ? '0' : '';
  const combined = hasDot ? `${groupedInt}.${decRaw}` : groupedInt;
  return formatDigits(combined, numerals);
}

/**
 * Parse a user-entered money string (accepts Latin & Devanagari digits, commas,
 * currency symbols like रू / Rs. / NPR) into integer paisa.
 * Returns null if invalid or empty.
 */
export function parseMoney(input: string | number): number | null {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return null;
    return Math.round(input * 100);
  }
  if (typeof input !== 'string') return null;

  const trimmed = input.trim();
  if (!trimmed) return null;

  const latin = toLatinDigits(trimmed)
    .replace(/रू|Rs\.?|NPR|\/-|,/gi, '')
    .replace(/\s+/g, '');

  if (!latin) return null;

  const match = latin.match(/^([+-])?(\d+)(?:\.(\d*))?$/);
  if (!match) {
    // Also support leading dot like ".50"
    const dotMatch = latin.match(/^([+-])?\.(\d+)$/);
    if (!dotMatch) return null;
    const sign = dotMatch[1] === '-' ? -1 : 1;
    const decStr = (dotMatch[2] + '00').slice(0, 2);
    const extra = dotMatch[2].length > 2 ? Number('0.' + dotMatch[2].slice(2)) : 0;
    return sign * Math.round(Number(decStr) + extra);
  }

  const sign = match[1] === '-' ? -1 : 1;
  const intStr = match[2];
  const decPart = match[3] ?? '';
  const rupees = Number(intStr);
  if (!Number.isSafeInteger(rupees)) return null;

  const paddedDec = (decPart + '00').slice(0, 2);
  let paisa = rupees * 100 + Number(paddedDec);
  if (decPart.length > 2 && Number(decPart[2]) >= 5) {
    paisa += 1;
  }
  if (!Number.isSafeInteger(paisa)) return null;
  return sign * paisa;
}

export function paisaToInputString(
  paisa: number | null | undefined,
  numerals: NumeralSystem = 'latin'
): string {
  if (paisa === null || paisa === undefined || !Number.isFinite(paisa)) return '';
  const abs = Math.abs(Math.round(paisa));
  const whole = Math.floor(abs / 100);
  const rem = abs % 100;
  const grouped = groupNepaliDigits(String(whole));
  const str = rem > 0 ? `${grouped}.${String(rem).padStart(2, '0')}` : grouped;
  return formatDigits(str, numerals);
}
