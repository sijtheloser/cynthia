import { isValidMonthDay } from '@/lib/saints/rotation';
import { SLUG_PATTERN } from '@/lib/saints/schemas';

export const SUPPORTED_PORTRAIT_EXTENSIONS = [
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.heic',
  '.heif',
] as const;

export type SupportedPortraitExtension = (typeof SUPPORTED_PORTRAIT_EXTENSIONS)[number];

export interface ParsedPortraitFilename {
  feastMonth: number;
  feastDay: number;
  slug: string | null;
}

const EXTENSION_SET = new Set<string>(SUPPORTED_PORTRAIT_EXTENSIONS);

/**
 * Formats a calendar month and day as a zero-padded `MM-DD` prefix (e.g. `01-01`, `10-04`).
 */
export function formatFeastDatePrefix(feastMonth: number, feastDay: number): string {
  const mm = String(feastMonth).padStart(2, '0');
  const dd = String(feastDay).padStart(2, '0');
  return `${mm}-${dd}`;
}

function splitFilenameAndExtension(filename: string): { base: string; ext: string } | null {
  const trimmed = filename.trim();
  const lastDot = trimmed.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === trimmed.length - 1) {
    return null;
  }
  const base = trimmed.slice(0, lastDot);
  const ext = trimmed.slice(lastDot).toLowerCase();
  if (!EXTENSION_SET.has(ext)) {
    return null;
  }
  return { base, ext };
}

/**
 * Finds the best matching local portrait filename in a directory listing for a given
 * `(feastMonth, feastDay, slug)` tuple.
 *
 * Priority:
 * 1. Exact slug-qualified filename: `MM-DD-<slug>.<ext>` (case-insensitive)
 * 2. Bare feast-date filename: `MM-DD.<ext>` (case-insensitive)
 */
export function findMatchingPortraitFilename(
  filenames: readonly string[],
  feastMonth: number,
  feastDay: number,
  slug: string,
): string | null {
  if (!isValidMonthDay(feastMonth, feastDay)) {
    return null;
  }

  const datePrefix = formatFeastDatePrefix(feastMonth, feastDay);
  const normalizedSlug = slug.trim().toLowerCase();
  const slugQualifiedTarget = normalizedSlug ? `${datePrefix}-${normalizedSlug}` : null;

  let dateOnlyMatch: string | null = null;

  for (const filename of filenames) {
    const split = splitFilenameAndExtension(filename);
    if (!split) continue;

    const normalizedBase = split.base.toLowerCase();
    if (slugQualifiedTarget && normalizedBase === slugQualifiedTarget) {
      return filename;
    }
    if (dateOnlyMatch === null && normalizedBase === datePrefix) {
      dateOnlyMatch = filename;
    }
  }

  return dateOnlyMatch;
}

/**
 * Parses a date-keyed portrait filename (`MM-DD.<ext>` or `MM-DD-<slug>.<ext>`).
 * Returns `null` for non-matching files (such as `README.md` or invalid calendar dates).
 */
export function parsePortraitFilenameDate(filename: string): ParsedPortraitFilename | null {
  const split = splitFilenameAndExtension(filename);
  if (!split) {
    return null;
  }

  const match = /^(\d{2})-(\d{2})(?:-(.+))?$/.exec(split.base.toLowerCase());
  if (!match) {
    return null;
  }

  const feastMonth = Number.parseInt(match[1], 10);
  const feastDay = Number.parseInt(match[2], 10);
  if (!isValidMonthDay(feastMonth, feastDay)) {
    return null;
  }

  const rawSlug = match[3]?.trim() ?? null;
  if (rawSlug !== null && !SLUG_PATTERN.test(rawSlug)) {
    return null;
  }

  return {
    feastMonth,
    feastDay,
    slug: rawSlug,
  };
}
