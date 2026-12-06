import { formatFeastDatePrefix } from '@/lib/saints/local-portraits';
import { isValidMonthDay } from '@/lib/saints/rotation';

export interface CalendarLedgerRow {
  feastMonth: number;
  feastDay: number;
  name: string;
  slug: string;
  status: 'draft' | 'published';
  hasPortrait: boolean;
  prayerCount: number;
  hasNovena: boolean;
  sourceUrl: string | null;
}

export interface CalendarDateKey {
  month: number;
  day: number;
  key: string;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

const MONTH_LOOKUP: Readonly<Record<string, number>> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function parseSingleDateToken(
  token: string,
  inheritedMonth?: number,
): { month: number; day: number } {
  const cleaned = token.trim().replace(/,/g, '').replace(/\s+/g, ' ');
  if (!cleaned) {
    throw new Error('Empty date token.');
  }

  // Bare day number inheriting month from the range start (e.g. "December 1 - 10")
  if (/^\d{1,2}$/.test(cleaned)) {
    if (!inheritedMonth) {
      throw new Error(`Missing month for day "${cleaned}".`);
    }
    const day = Number.parseInt(cleaned, 10);
    if (!isValidMonthDay(inheritedMonth, day)) {
      throw new Error(`Invalid calendar date: ${MONTH_NAMES[inheritedMonth - 1]} ${day}.`);
    }
    return { month: inheritedMonth, day };
  }

  // Numeric MM/DD or MM-DD
  const numericMatch = /^(\d{1,2})[/-](\d{1,2})$/.exec(cleaned);
  if (numericMatch) {
    const month = Number.parseInt(numericMatch[1], 10);
    const day = Number.parseInt(numericMatch[2], 10);
    if (!isValidMonthDay(month, day)) {
      throw new Error(`Invalid calendar date: "${cleaned}".`);
    }
    return { month, day };
  }

  // "December 1" or "Dec 1"
  const monthFirstMatch = /^([a-zA-Z]+)\.?\s+(\d{1,2})$/.exec(cleaned);
  if (monthFirstMatch) {
    const month = MONTH_LOOKUP[monthFirstMatch[1].toLowerCase()];
    const day = Number.parseInt(monthFirstMatch[2], 10);
    if (!month || !isValidMonthDay(month, day)) {
      throw new Error(`Invalid calendar date: "${cleaned}".`);
    }
    return { month, day };
  }

  // "1 December" or "1 Dec"
  const dayFirstMatch = /^(\d{1,2})\s+([a-zA-Z]+)\.?$/.exec(cleaned);
  if (dayFirstMatch) {
    const day = Number.parseInt(dayFirstMatch[1], 10);
    const month = MONTH_LOOKUP[dayFirstMatch[2].toLowerCase()];
    if (!month || !isValidMonthDay(month, day)) {
      throw new Error(`Invalid calendar date: "${cleaned}".`);
    }
    return { month, day };
  }

  throw new Error(`Could not parse calendar date "${cleaned}".`);
}

function nextCalendarDay(month: number, day: number): { month: number; day: number } {
  const maxDay = DAYS_IN_MONTH[month - 1];
  if (day < maxDay) {
    return { month, day: day + 1 };
  }
  return { month: month === 12 ? 1 : month + 1, day: 1 };
}

/**
 * Parses a single date or inclusive calendar range (e.g., `"December 1 - 10"`, `"Dec 1-10"`,
 * `"12/01 - 12/10"`, `"January 28 - February 3"`, `"Dec 30 - Jan 2"`, `"December 5"`)
 * into an ordered list of `{ month, day, key: 'MM-DD' }` entries.
 */
export function parseDateRangeExpression(input: string): CalendarDateKey[] {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('Date or date range expression cannot be empty.');
  }

  // Split on range separators: " - ", "–", "—", " to ", or compact "Dec 1-10" (not MM-DD)
  let startRaw = trimmed;
  let endRaw: string | null = null;

  const explicitSeparator = /\s+(?:-|–|—|to)\s+/i.exec(trimmed);
  if (explicitSeparator && explicitSeparator.index !== undefined) {
    startRaw = trimmed.slice(0, explicitSeparator.index).trim();
    endRaw = trimmed.slice(explicitSeparator.index + explicitSeparator[0].length).trim();
  } else if (/[–—]/.test(trimmed)) {
    const parts = trimmed.split(/[–—]/);
    if (parts.length !== 2) {
      throw new Error(`Invalid date range expression: "${input}".`);
    }
    startRaw = parts[0].trim();
    endRaw = parts[1].trim();
  } else if (!/^\d{1,2}-\d{1,2}$/.test(trimmed) && /-/.test(trimmed)) {
    const dashIndex = trimmed.indexOf('-');
    startRaw = trimmed.slice(0, dashIndex).trim();
    endRaw = trimmed.slice(dashIndex + 1).trim();
  }

  const start = parseSingleDateToken(startRaw);
  if (!endRaw) {
    return [{ ...start, key: formatFeastDatePrefix(start.month, start.day) }];
  }

  const end = parseSingleDateToken(endRaw, start.month);
  const results: CalendarDateKey[] = [];
  let cursor = { ...start };

  for (let guard = 0; guard < 366; guard += 1) {
    results.push({
      month: cursor.month,
      day: cursor.day,
      key: formatFeastDatePrefix(cursor.month, cursor.day),
    });
    if (cursor.month === end.month && cursor.day === end.day) {
      return results;
    }
    cursor = nextCalendarDay(cursor.month, cursor.day);
  }

  throw new Error(`Date range "${input}" exceeded 366 calendar days.`);
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

/**
 * Renders the metadata-only `tasks/saints-calendar.md` ledger from live Supabase rows.
 * Never includes saint biographies, reflections, quotes, or prayer texts.
 */
export function renderSaintsCalendarMarkdown(
  rows: readonly CalendarLedgerRow[],
  syncedAtIso: string = new Date().toISOString(),
): string {
  const sorted = [...rows].sort(
    (a, b) =>
      a.feastMonth - b.feastMonth ||
      a.feastDay - b.feastDay ||
      a.slug.localeCompare(b.slug),
  );

  const uniqueDateKeys = new Set<string>();
  let publishedCount = 0;
  let draftCount = 0;
  let missingPortraitCount = 0;

  const byMonth = new Map<number, CalendarLedgerRow[]>();
  const uniqueDatesByMonth = new Map<number, Set<string>>();

  for (const row of sorted) {
    const key = formatFeastDatePrefix(row.feastMonth, row.feastDay);
    uniqueDateKeys.add(key);
    if (row.status === 'published') publishedCount += 1;
    else draftCount += 1;
    if (!row.hasPortrait) missingPortraitCount += 1;

    const monthRows = byMonth.get(row.feastMonth) ?? [];
    monthRows.push(row);
    byMonth.set(row.feastMonth, monthRows);

    const monthKeys = uniqueDatesByMonth.get(row.feastMonth) ?? new Set<string>();
    monthKeys.add(key);
    uniqueDatesByMonth.set(row.feastMonth, monthKeys);
  }

  const lines: string[] = [
    '# SAINTLY — Liturgical Calendar Ledger (Metadata Only)',
    '',
    '> Auto-synced from Supabase by `scripts/upsert-saint.ts` (`npm run sync:calendar`).',
    '> Stores **metadata only** (date, saint name, slug, status, portrait/prayer/novena flags, and source URL) — never third-party biographies or prayer prose.',
    '> `/add-saint` and `/swarm` read this ledger first to skip dates that already exist in Supabase.',
    '',
    '## Coverage Summary',
    '',
    `- **Unique calendar dates populated:** ${uniqueDateKeys.size} / 366`,
    `- **Total saint entries:** ${sorted.length} (${publishedCount} published, ${draftCount} draft)`,
    `- **Missing portraits (Marian monogram fallback):** ${missingPortraitCount}`,
    `- **Last synced:** ${syncedAtIso}`,
    '',
    '## Monthly Coverage',
    '',
    '| Month | Populated Dates | Saints |',
    '| --- | ---: | ---: |',
  ];

  for (let month = 1; month <= 12; month += 1) {
    const populatedInMonth = uniqueDatesByMonth.get(month)?.size ?? 0;
    const totalInMonth = byMonth.get(month)?.length ?? 0;
    lines.push(
      `| ${MONTH_NAMES[month - 1]} | ${populatedInMonth} / ${DAYS_IN_MONTH[month - 1]} | ${totalInMonth} |`,
    );
  }

  lines.push('', '## Populated Dates', '');

  if (sorted.length === 0) {
    lines.push('_No saints are currently stored in Supabase._', '');
  } else {
    for (let month = 1; month <= 12; month += 1) {
      const monthRows = byMonth.get(month);
      if (!monthRows || monthRows.length === 0) continue;

      lines.push(
        `### ${MONTH_NAMES[month - 1]}`,
        '',
        '| Date | Saint | Slug | Status | Portrait | Prayers | Novena | Source |',
        '| --- | --- | --- | --- | --- | ---: | --- | --- |',
      );

      for (const row of monthRows) {
        const key = formatFeastDatePrefix(row.feastMonth, row.feastDay);
        const portraitLabel = row.hasPortrait ? 'Uploaded' : 'Monogram';
        const novenaLabel = row.hasNovena ? 'Yes' : 'No';
        const sourceLabel = row.sourceUrl ? escapeMarkdownCell(row.sourceUrl) : '—';
        lines.push(
          `| ${key} | ${escapeMarkdownCell(row.name)} | \`${escapeMarkdownCell(row.slug)}\` | ${row.status} | ${portraitLabel} | ${row.prayerCount} | ${novenaLabel} | ${sourceLabel} |`,
        );
      }

      lines.push('');
    }
  }

  return `${lines.join('\n').trimEnd()}\n`;
}

/**
 * Extracts every populated `MM-DD` date key from a `tasks/saints-calendar.md` file.
 */
export function parsePopulatedDatesFromCalendarMarkdown(markdown: string): Set<string> {
  const populated = new Set<string>();
  for (const line of markdown.split(/\r?\n/)) {
    const match = /^\|\s*(\d{2})-(\d{2})\s*\|/.exec(line.trim());
    if (!match) continue;
    const month = Number.parseInt(match[1], 10);
    const day = Number.parseInt(match[2], 10);
    if (isValidMonthDay(month, day)) {
      populated.add(formatFeastDatePrefix(month, day));
    }
  }
  return populated;
}
