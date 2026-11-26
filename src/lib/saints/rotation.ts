export interface CalendarDateParts {
  year: number;
  month: number;
  day: number;
}

export interface LocalDateTimeParts extends CalendarDateParts {
  hour: number;
}

export interface RotatableSaint {
  id: string;
  slug: string;
  feast_month: number;
  feast_day: number;
}

export interface SaintOfTheDayResult<T extends RotatableSaint> {
  saint: T;
  isFeast: boolean;
  coFeastSaints: T[];
}

export type DailyPrayerBucket = 'morning' | 'devotion' | 'evening';

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function isValidMonthDay(month: number, day: number, year?: number): boolean {
  if (!Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (month < 1 || month > 12 || day < 1) return false;
  const maxDay =
    month === 2 && year !== undefined ? (isLeapYear(year) ? 29 : 28) : DAYS_IN_MONTH[month - 1];
  return day <= maxDay;
}

/**
 * Strictly parses a YYYY-MM-DD preview date string, rejecting calendar overflows
 * such as 2026-02-29 (non-leap year) or 2026-02-31.
 */
export function parseStrictDateParam(raw: string | null | undefined): CalendarDateParts | null {
  if (!raw) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidMonthDay(month, day, year)) return null;

  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() + 1 !== month ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

/**
 * Resolves local calendar year, month, day, and hour for an IANA timezone string,
 * safely falling back to UTC if the timezone header/cookie is missing or invalid.
 */
export function resolveLocalCalendarParts(
  timeZone?: string | null,
  now: Date = new Date(),
): LocalDateTimeParts {
  let tz = 'UTC';
  if (timeZone) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone }).format(now);
      tz = timeZone;
    } catch {
      tz = 'UTC';
    }
  }

  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(now);
  const readPart = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);

  const hourRaw = readPart('hour');
  return {
    year: readPart('year'),
    month: readPart('month'),
    day: readPart('day'),
    hour: hourRaw === 24 ? 0 : hourRaw,
  };
}

/**
 * Pure UTC day-of-year calculation (1..366) immune to DST transitions.
 */
export function dayOfYear(parts: CalendarDateParts): number {
  const current = Date.UTC(parts.year, parts.month - 1, parts.day);
  const startOfYear = Date.UTC(parts.year, 0, 0);
  return Math.round((current - startOfYear) / 86_400_000);
}

/**
 * Observes Feb 29 feasts on Feb 28 in non-leap years so leap-day saints never vanish.
 */
export function observedFeastDay(
  feastMonth: number,
  feastDay: number,
  year: number,
): { month: number; day: number } {
  if (feastMonth === 2 && feastDay === 29 && !isLeapYear(year)) {
    return { month: 2, day: 28 };
  }
  return { month: feastMonth, day: feastDay };
}

export function selectSaintOfTheDay<T extends RotatableSaint>(
  saints: readonly T[],
  date: CalendarDateParts,
): SaintOfTheDayResult<T> | null {
  if (saints.length === 0) return null;

  const sorted = [...saints].sort(
    (a, b) =>
      a.feast_month - b.feast_month ||
      a.feast_day - b.feast_day ||
      a.slug.localeCompare(b.slug),
  );

  const matches = sorted.filter((saint) => {
    const observed = observedFeastDay(saint.feast_month, saint.feast_day, date.year);
    return observed.month === date.month && observed.day === date.day;
  });

  if (matches.length === 1) {
    return { saint: matches[0], isFeast: true, coFeastSaints: [] };
  }

  if (matches.length > 1) {
    const idx = date.year % matches.length;
    return {
      saint: matches[idx],
      isFeast: true,
      coFeastSaints: matches.filter((_, i) => i !== idx),
    };
  }

  const index = dayOfYear(date) % sorted.length;
  return { saint: sorted[index], isFeast: false, coFeastSaints: [] };
}

export function daysUntilFeast(
  feast: { month: number; day: number },
  from: CalendarDateParts,
): number {
  const baseMs = Date.UTC(from.year, from.month - 1, from.day);
  const thisYear = observedFeastDay(feast.month, feast.day, from.year);
  let targetMs = Date.UTC(from.year, thisYear.month - 1, thisYear.day);

  if (targetMs < baseMs) {
    const nextYear = observedFeastDay(feast.month, feast.day, from.year + 1);
    targetMs = Date.UTC(from.year + 1, nextYear.month - 1, nextYear.day);
  }

  return Math.round((targetMs - baseMs) / 86_400_000);
}

export function getDailyPrayerBucket(hour: number): DailyPrayerBucket {
  if (hour < 12) return 'morning';
  if (hour < 18) return 'devotion';
  return 'evening';
}
