/**
 * Nepal Time (Asia/Kathmandu, UTC+05:45, no DST) & Bikram Sambat (BS) Calendar utilities.
 *
 * All dates in MongoDB are stored as standard UTC Gregorian Date objects.
 * Bikram Sambat (BS) is computed deterministically for display and Nepali UX.
 */

export const NEPAL_TIMEZONE = 'Asia/Kathmandu';
export const NEPAL_UTC_OFFSET_MINUTES = 5 * 60 + 45; // +05:45 (345 mins)
const MS_PER_DAY = 86_400_000;

export const BS_MONTHS_EN = [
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

export const BS_MONTHS_NE = [
  'वैशाख',
  'जेठ',
  'असार',
  'श्रावण',
  'भदौ',
  'असोज',
  'कार्तिक',
  'मंसिर',
  'पुस',
  'माघ',
  'फागुन',
  'चैत',
] as const;

const DEVANAGARI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];

/**
 * Verified Nepali Panchanga month lengths for BS 2070 through BS 2090 (2013 AD – 2034 AD).
 * Anchor: 2070-01-01 BS == 2013-04-14 AD (Nepal local date).
 */
const BS_START_YEAR = 2070;
const BS_ANCHOR_AD_UTC = Date.UTC(2013, 3, 14); // 2013-04-14

const BS_MONTH_DAYS: Record<number, readonly number[]> = {
  2070: [31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 30, 30], // 365
  2071: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 365
  2072: [31, 32, 31, 32, 31, 30, 30, 29, 30, 29, 30, 30], // 365 -> 2073-01-01 = 2016-04-13 (2016 leap)
  2073: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31], // 366 -> 2074-01-01 = 2017-04-14
  2074: [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30], // 365 -> 2075-01-01 = 2018-04-14
  2075: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 365 -> 2076-01-01 = 2019-04-14
  2076: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30], // 365 -> 2077-01-01 = 2020-04-13 (2020 leap)
  2077: [31, 32, 32, 31, 31, 30, 30, 30, 29, 30, 29, 31], // 366 -> 2078-01-01 = 2021-04-14
  2078: [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30], // 365 -> 2079-01-01 = 2022-04-14
  2079: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 365 -> 2080-01-01 = 2023-04-14
  2080: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30], // 365 -> 2081-01-01 = 2024-04-13 (2024 leap)
  2081: [31, 31, 32, 32, 31, 30, 30, 30, 29, 30, 30, 30], // 366 -> 2082-01-01 = 2025-04-14
  2082: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 365 -> 2083-01-01 = 2026-04-14
  2083: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 365 -> 2084-01-01 = 2027-04-14
  2084: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30], // 365 -> 2085-01-01 = 2028-04-13 (2028 leap)
  2085: [31, 32, 31, 32, 31, 31, 29, 30, 30, 29, 30, 30], // 366 -> 2086-01-01 = 2029-04-14
  2086: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 365 -> 2087-01-01 = 2030-04-14
  2087: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30], // 365 -> 2088-01-01 = 2031-04-14
  2088: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 30], // 365 -> 2089-01-01 = 2032-04-13 (2032 leap)
  2089: [31, 32, 31, 32, 31, 30, 30, 30, 30, 29, 30, 30], // 366 -> 2090-01-01 = 2033-04-14
  2090: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 365
};

export interface BsDate {
  year: number;
  month: number; // 1..12
  day: number; // 1..32
  monthNameEn: string;
  monthNameNe: string;
}

export function toDevanagariDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => DEVANAGARI_DIGITS[Number(d)]);
}

/**
 * Returns the calendar date (year, month 1..12, day 1..31) in Asia/Kathmandu.
 * Nepal does not observe DST, so adding +05:45 to UTC is exact and deterministic.
 */
export function getNepalDateParts(date: Date): { year: number; month: number; day: number } {
  const shifted = new Date(date.getTime() + NEPAL_UTC_OFFSET_MINUTES * 60_000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

/**
 * Returns the UTC Date representing 00:00:00 in Asia/Kathmandu for the given Date.
 */
export function startOfNepalDay(date: Date): Date {
  const { year, month, day } = getNepalDateParts(date);
  return new Date(Date.UTC(year, month - 1, day) - NEPAL_UTC_OFFSET_MINUTES * 60_000);
}

/**
 * Returns YYYY-MM-DD key in Asia/Kathmandu (used for idempotency keys & daily digests).
 */
export function getNepalDateKey(date: Date): string {
  const { year, month, day } = getNepalDateParts(date);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Signed whole-day difference between two dates using Asia/Kathmandu calendar days.
 * Positive when `target` is in the future relative to `from`.
 */
export function diffNepalDays(target: Date, from: Date): number {
  const t = getNepalDateParts(target);
  const f = getNepalDateParts(from);
  const tUtc = Date.UTC(t.year, t.month - 1, t.day);
  const fUtc = Date.UTC(f.year, f.month - 1, f.day);
  return Math.round((tUtc - fUtc) / MS_PER_DAY);
}

/**
 * Converts a Gregorian Date (interpreted in Asia/Kathmandu calendar day) to Bikram Sambat.
 * Returns null if outside the supported BS 2070–2090 table range.
 */
export function adToBs(date: Date): BsDate | null {
  const { year, month, day } = getNepalDateParts(date);
  const targetUtc = Date.UTC(year, month - 1, day);
  let remainingDays = Math.floor((targetUtc - BS_ANCHOR_AD_UTC) / MS_PER_DAY);

  if (remainingDays < 0) return null;

  for (let bsYear = BS_START_YEAR; bsYear <= 2090; bsYear++) {
    const months = BS_MONTH_DAYS[bsYear];
    if (!months) return null;

    for (let mIdx = 0; mIdx < 12; mIdx++) {
      const monthLen = months[mIdx];
      if (remainingDays < monthLen) {
        return {
          year: bsYear,
          month: mIdx + 1,
          day: remainingDays + 1,
          monthNameEn: BS_MONTHS_EN[mIdx],
          monthNameNe: BS_MONTHS_NE[mIdx],
        };
      }
      remainingDays -= monthLen;
    }
  }

  return null;
}

/**
 * Formats a Date in either Gregorian (AD) or Bikram Sambat (BS) for English or Nepali UI.
 */
export function formatNepalDate(
  input: Date | string,
  options: { locale?: 'en' | 'ne'; calendar?: 'AD' | 'BS' } = {}
): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return '—';

  const locale = options.locale ?? 'en';
  const calendar = options.calendar ?? 'AD';

  if (calendar === 'BS') {
    const bs = adToBs(date);
    if (bs) {
      if (locale === 'ne') {
        return `${toDevanagariDigits(bs.year)} ${bs.monthNameNe} ${toDevanagariDigits(bs.day)} (वि.सं.)`;
      }
      return `${bs.day} ${bs.monthNameEn} ${bs.year} BS`;
    }
  }

  return new Intl.DateTimeFormat(locale === 'ne' ? 'ne-NP' : 'en-NP', {
    timeZone: NEPAL_TIMEZONE,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}
