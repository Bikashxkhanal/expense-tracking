import NepaliDate, { dateConfigMap } from 'nepali-date-converter';

export interface BsDate {
  y: number;
  m: number; // 1-12
  d: number; // 1-32
}

export interface BsYearMonth {
  y: number;
  m: number; // 1-12
}

export const NEPAL_TIMEZONE = 'Asia/Kathmandu';
export const BS_MIN_YEAR = 2000;
export const BS_MAX_YEAR = 2090;
export const BS_CALENDAR_LIBRARY = 'nepali-date-converter@3.4.2';

export class BsDateRangeError extends Error {
  public readonly code = 'BS_DATE_OUT_OF_RANGE';
  constructor(message: string) {
    super(message);
    this.name = 'BsDateRangeError';
  }
}

export const BS_MONTH_NAMES_EN = [
  'Baisakh',
  'Jestha',
  'Ashadh',
  'Shrawan',
  'Bhadra',
  'Ashwin',
  'Kartik',
  'Mangsir',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra',
] as const;

export const BS_MONTH_NAMES_SHORT_EN = [
  'Bai',
  'Jes',
  'Asa',
  'Shr',
  'Bha',
  'Ash',
  'Kar',
  'Man',
  'Pou',
  'Mag',
  'Fal',
  'Cha',
] as const;

export const BS_MONTH_NAMES_NE = [
  'बैशाख',
  'जेठ',
  'असार',
  'श्रावण',
  'भदौ',
  'असोज',
  'कार्तिक',
  'मंसिर',
  'पौष',
  'माघ',
  'फाल्गुन',
  'चैत्र',
] as const;

export const BS_MONTH_NAMES_SHORT_NE = [
  'बै',
  'जे',
  'अ',
  'श्रा',
  'भ',
  'असो',
  'का',
  'मं',
  'पौ',
  'मा',
  'फा',
  'चै',
] as const;

export const WEEKDAY_NAMES_SHORT_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const WEEKDAY_NAMES_SHORT_NE = ['आइत', 'सोम', 'मंगल', 'बुध', 'बिहि', 'शुक्र', 'शनि'] as const;

const MONTH_CONFIG_KEYS = [
  'Baisakh',
  'Jestha',
  'Asar',
  'Shrawan',
  'Bhadra',
  'Aswin',
  'Kartik',
  'Mangsir',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra',
] as const;

const DEVANAGARI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
const DIGIT_MAP_TO_DEVANAGARI: Record<string, string> = {
  '0': '०',
  '1': '१',
  '2': '२',
  '3': '३',
  '4': '४',
  '5': '५',
  '6': '६',
  '7': '७',
  '8': '८',
  '9': '९',
};
const DIGIT_MAP_TO_LATIN: Record<string, string> = {
  '०': '0',
  '१': '1',
  '२': '2',
  '३': '3',
  '४': '4',
  '५': '5',
  '६': '6',
  '७': '7',
  '८': '8',
  '९': '9',
};

export function toDevanagariDigits(input: string | number): string {
  return String(input).replace(/[0-9]/g, (ch) => DIGIT_MAP_TO_DEVANAGARI[ch] ?? ch);
}

export function toLatinDigits(input: string): string {
  return input.replace(/[०-९]/g, (ch) => DIGIT_MAP_TO_LATIN[ch] ?? ch);
}

export function formatDigits(
  input: string | number,
  numerals: 'latin' | 'devanagari' = 'latin'
): string {
  return numerals === 'devanagari' ? toDevanagariDigits(input) : String(input);
}

function assertYearInRange(y: number): void {
  if (!Number.isInteger(y) || y < BS_MIN_YEAR || y > BS_MAX_YEAR) {
    throw new BsDateRangeError(
      `BS year ${y} is out of supported range (${BS_MIN_YEAR}–${BS_MAX_YEAR}).`
    );
  }
}

export function daysInBsMonth(y: number, m: number): number {
  assertYearInRange(y);
  if (!Number.isInteger(m) || m < 1 || m > 12) {
    throw new BsDateRangeError(`BS month ${m} is invalid. Expected 1–12.`);
  }
  const yearConfig = dateConfigMap[String(y)];
  if (!yearConfig) {
    throw new BsDateRangeError(
      `BS year ${y} is not available in ${BS_CALENDAR_LIBRARY} lookup table.`
    );
  }
  const key = MONTH_CONFIG_KEYS[m - 1];
  return yearConfig[key];
}

export function isValidBs(bs: Partial<BsDate> | null | undefined): bs is BsDate {
  if (!bs) return false;
  const { y, m, d } = bs;
  if (
    typeof y !== 'number' ||
    typeof m !== 'number' ||
    typeof d !== 'number' ||
    !Number.isInteger(y) ||
    !Number.isInteger(m) ||
    !Number.isInteger(d)
  ) {
    return false;
  }
  if (y < BS_MIN_YEAR || y > BS_MAX_YEAR) return false;
  if (m < 1 || m > 12) return false;
  const maxDay = daysInBsMonth(y, m);
  return d >= 1 && d <= maxDay;
}

function assertValidBs(bs: BsDate): void {
  assertYearInRange(bs.y);
  if (!Number.isInteger(bs.m) || bs.m < 1 || bs.m > 12) {
    throw new BsDateRangeError(`BS month ${bs.m} is invalid. Expected 1–12.`);
  }
  const maxDay = daysInBsMonth(bs.y, bs.m);
  if (!Number.isInteger(bs.d) || bs.d < 1 || bs.d > maxDay) {
    throw new BsDateRangeError(
      `BS date ${bs.y}-${String(bs.m).padStart(2, '0')}-${String(bs.d).padStart(2, '0')} is invalid. Month has ${maxDay} days.`
    );
  }
}

/**
 * Extract the calendar date (year, month 1-12, day 1-31) in Asia/Kathmandu (UTC+5:45).
 */
export function getKathmanduDateParts(date: Date): { year: number; month: number; day: number } {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new BsDateRangeError('Invalid AD Date provided.');
  }
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: NEPAL_TIMEZONE,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  });
  const parts = formatter.formatToParts(date);
  const year = Number(parts.find((p) => p.type === 'year')?.value);
  const month = Number(parts.find((p) => p.type === 'month')?.value);
  const day = Number(parts.find((p) => p.type === 'day')?.value);
  return { year, month, day };
}

/**
 * Convert an AD Date (interpreted in Asia/Kathmandu timezone) to BS { y, m, d }.
 */
export function adToBs(adDate: Date): BsDate {
  const { year, month, day } = getKathmanduDateParts(adDate);
  // Construct local noon to prevent any DST/timezone boundary crossing inside nepali-date-converter
  const safeLocalDate = new Date(year, month - 1, day, 12, 0, 0);
  try {
    const nd = NepaliDate.fromAD(safeLocalDate);
    const result: BsDate = {
      y: nd.getYear(),
      m: nd.getMonth() + 1,
      d: nd.getDate(),
    };
    if (result.y < BS_MIN_YEAR || result.y > BS_MAX_YEAR) {
      throw new BsDateRangeError(
        `Converted BS year ${result.y} for AD date ${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')} is out of supported range (${BS_MIN_YEAR}–${BS_MAX_YEAR}).`
      );
    }
    return result;
  } catch (err) {
    if (err instanceof BsDateRangeError) throw err;
    throw new BsDateRangeError(
      `AD date ${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')} is outside supported BS range (${BS_MIN_YEAR}–${BS_MAX_YEAR}).`
    );
  }
}

/**
 * Convert a BS date { y, m, d } to an AD Date at UTC midnight of that AD calendar date.
 * Because UTC midnight is 05:45 NPT, both `toISOString().slice(0,10)` and Asia/Kathmandu
 * calendar formatting yield the exact AD date regardless of server timezone.
 */
export function bsToAd(bs: BsDate): Date {
  assertValidBs(bs);
  const nd = new NepaliDate(bs.y, bs.m - 1, bs.d);
  const ad = nd.getAD();
  return new Date(Date.UTC(ad.year, ad.month, ad.date, 0, 0, 0, 0));
}

/**
 * Return today's BS date in Asia/Kathmandu timezone.
 */
export function todayBs(now: Date = new Date()): BsDate {
  return adToBs(now);
}

/**
 * Format an AD Date as YYYY-MM-DD in Asia/Kathmandu timezone (or UTC date if produced by bsToAd).
 */
export function formatAdIso(adDate: Date): string {
  const { year, month, day } = getKathmanduDateParts(adDate);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function formatAdShort(adDate: Date): string {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: NEPAL_TIMEZONE,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  return formatter.format(adDate);
}

/**
 * Return 0 (Sun) .. 6 (Sat) weekday for a BS date.
 */
export function getBsWeekday(bs: BsDate): number {
  assertValidBs(bs);
  return bsToAd(bs).getUTCDay();
}

/**
 * Add (or subtract) BS months to a { y, m } pair.
 */
export function addBsMonths(ym: BsYearMonth, delta: number): BsYearMonth {
  if (!Number.isInteger(ym.m) || ym.m < 1 || ym.m > 12) {
    throw new BsDateRangeError(`BS month ${ym.m} is invalid. Expected 1–12.`);
  }
  const totalMonths = ym.y * 12 + (ym.m - 1) + delta;
  const newY = Math.floor(totalMonths / 12);
  const newM = ((totalMonths % 12) + 12) % 12 + 1;
  assertYearInRange(newY);
  return { y: newY, m: newM };
}

/**
 * Add (or subtract) days to a BS date.
 */
export function addBsDays(bs: BsDate, deltaDays: number): BsDate {
  const ad = bsToAd(bs);
  const next = new Date(ad.getTime() + deltaDays * 86_400_000);
  return adToBs(next);
}

/**
 * Compare two BS dates: -1 if a < b, 0 if equal, 1 if a > b.
 */
export function compareBs(a: BsDate, b: BsDate): number {
  if (a.y !== b.y) return a.y < b.y ? -1 : 1;
  if (a.m !== b.m) return a.m < b.m ? -1 : 1;
  if (a.d !== b.d) return a.d < b.d ? -1 : 1;
  return 0;
}

export function compareBsYearMonth(a: BsYearMonth, b: BsYearMonth): number {
  if (a.y !== b.y) return a.y < b.y ? -1 : 1;
  if (a.m !== b.m) return a.m < b.m ? -1 : 1;
  return 0;
}

export function isSameBsDate(a: BsDate, b: BsDate): boolean {
  return a.y === b.y && a.m === b.m && a.d === b.d;
}

export function isSameBsYearMonth(a: BsYearMonth, b: BsYearMonth): boolean {
  return a.y === b.y && a.m === b.m;
}

export function clampBsDay(y: number, m: number, desiredDay: number): number {
  const maxDay = daysInBsMonth(y, m);
  if (desiredDay >= 32) return maxDay;
  if (desiredDay < 1) return 1;
  return Math.min(desiredDay, maxDay);
}

export interface FormatBsOptions {
  numerals?: 'latin' | 'devanagari';
  language?: 'en' | 'ne';
  style?: 'long' | 'short' | 'numeric' | 'monthYear' | 'monthShort';
}

export function formatBs(bs: BsDate, options: FormatBsOptions = {}): string {
  const { numerals = 'latin', language = 'en', style = 'long' } = options;
  const monthNames = language === 'ne' ? BS_MONTH_NAMES_NE : BS_MONTH_NAMES_EN;
  const monthShortNames = language === 'ne' ? BS_MONTH_NAMES_SHORT_NE : BS_MONTH_NAMES_SHORT_EN;
  const monthName = monthNames[bs.m - 1] ?? String(bs.m);
  const monthShort = monthShortNames[bs.m - 1] ?? String(bs.m);

  let output: string;
  switch (style) {
    case 'numeric':
      output = `${bs.y}-${String(bs.m).padStart(2, '0')}-${String(bs.d).padStart(2, '0')}`;
      break;
    case 'short':
      output = `${bs.d} ${monthShort} ${bs.y}`;
      break;
    case 'monthYear':
      output = `${monthName} ${bs.y}`;
      break;
    case 'monthShort':
      output = monthShort;
      break;
    case 'long':
    default:
      output = `${bs.d} ${monthName} ${bs.y}`;
      break;
  }

  return formatDigits(output, numerals);
}

export function formatBsYearMonth(
  ym: BsYearMonth,
  options: { numerals?: 'latin' | 'devanagari'; language?: 'en' | 'ne'; short?: boolean } = {}
): string {
  const { numerals = 'latin', language = 'en', short = false } = options;
  const names = short
    ? language === 'ne'
      ? BS_MONTH_NAMES_SHORT_NE
      : BS_MONTH_NAMES_SHORT_EN
    : language === 'ne'
      ? BS_MONTH_NAMES_NE
      : BS_MONTH_NAMES_EN;
  const monthName = names[ym.m - 1] ?? String(ym.m);
  return formatDigits(short ? monthName : `${monthName} ${ym.y}`, numerals);
}

export function getBsMonthName(
  m: number,
  language: 'en' | 'ne' = 'en',
  short = false
): string {
  const arr = short
    ? language === 'ne'
      ? BS_MONTH_NAMES_SHORT_NE
      : BS_MONTH_NAMES_SHORT_EN
    : language === 'ne'
      ? BS_MONTH_NAMES_NE
      : BS_MONTH_NAMES_EN;
  return arr[m - 1] ?? String(m);
}

export function bsDateKey(bs: BsDate): string {
  return `${bs.y}-${String(bs.m).padStart(2, '0')}-${String(bs.d).padStart(2, '0')}`;
}

export function bsMonthKey(ym: BsYearMonth): string {
  return `${ym.y}-${String(ym.m).padStart(2, '0')}`;
}

export function parseBsDateKey(key: string): BsDate | null {
  const match = toLatinDigits(key.trim()).match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!match) return null;
  const bs = { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
  return isValidBs(bs) ? bs : null;
}

export function enumerateBsMonths(from: BsYearMonth, to: BsYearMonth): BsYearMonth[] {
  if (compareBsYearMonth(from, to) > 0) return [];
  const result: BsYearMonth[] = [];
  let cursor = { y: from.y, m: from.m };
  while (compareBsYearMonth(cursor, to) <= 0) {
    result.push({ y: cursor.y, m: cursor.m });
    cursor = addBsMonths(cursor, 1);
  }
  return result;
}

export function getWeekdayOrder(weekStart: 'sunday' | 'monday' | 'saturday'): number[] {
  if (weekStart === 'monday') return [1, 2, 3, 4, 5, 6, 0];
  if (weekStart === 'saturday') return [6, 0, 1, 2, 3, 4, 5];
  return [0, 1, 2, 3, 4, 5, 6];
}

export { DEVANAGARI_DIGITS };
