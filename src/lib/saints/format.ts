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

const HONORIFIC_PREFIXES = [
  /^Pope\s+Saint\s+/i,
  /^Saint\s+/i,
  /^St\.?\s+/i,
  /^Blessed\s+/i,
  /^Bl\.?\s+/i,
  /^Venerable\s+/i,
  /^Ven\.?\s+/i,
  /^Our\s+Lady\s+of\s+/i,
];

export function stripSaintHonorific(name: string): string {
  let result = name.trim();
  for (const pattern of HONORIFIC_PREFIXES) {
    if (pattern.test(result)) {
      result = result.replace(pattern, '').trim();
      break;
    }
  }
  return result || name.trim();
}

export function getSaintMonogram(name: string): string {
  const stripped = stripSaintHonorific(name);
  const first = stripped.charAt(0).toUpperCase();
  return first || 'S';
}

/**
 * Only parenthetical instructions count as rubrics; spoken lines beginning with
 * "Pray " (such as in The Angelus or Regina Caeli) remain standard prayer text.
 */
export function isRubricLine(line: string): boolean {
  return /^\(.*\)$/.test(line.trim());
}

export function slugifySaintName(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getSaintTeaser(
  teaser: string | null | undefined,
  background: string | null | undefined = '',
  maxLen = 140,
): string {
  const cleanTeaser = teaser?.trim();
  if (cleanTeaser) return cleanTeaser;

  const cleanBg = (background ?? '').replace(/\s+/g, ' ').trim();
  if (!cleanBg) return '';
  if (cleanBg.length <= maxLen) return cleanBg;

  const slice = cleanBg.slice(0, maxLen);
  const lastSpace = slice.lastIndexOf(' ');
  const trimmed = lastSpace > Math.floor(maxLen * 0.5) ? slice.slice(0, lastSpace) : slice;
  return `${trimmed.replace(/[.,;:!?-]+$/, '')}…`;
}

export function formatFeastLabel(month: number, day: number): string {
  const monthName = MONTH_NAMES[month - 1] ?? '';
  return monthName ? `${monthName} ${day}` : '';
}

const UUID_PORTRAIT_PATH_PATTERN =
  /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jpg$/i;

export function toPortraitThumbPath(portraitPath: string | null | undefined): string | null {
  const cleanPath = portraitPath?.trim().replace(/^\/+/, '');
  if (!cleanPath) return null;
  const match = UUID_PORTRAIT_PATH_PATTERN.exec(cleanPath);
  if (!match) return null;
  return `${match[1]}-thumb.jpg`;
}

export function getPortraitStoragePaths(portraitPath: string | null | undefined): string[] {
  const cleanPath = portraitPath?.trim().replace(/^\/+/, '');
  if (!cleanPath) return [];
  const thumbPath = toPortraitThumbPath(cleanPath);
  return thumbPath ? [cleanPath, thumbPath] : [cleanPath];
}

export function matchesFeastQuery(feastMonth: number, feastDay: number, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;

  const fullMonth = MONTH_NAMES[feastMonth - 1]?.toLowerCase() ?? '';
  if (!fullMonth) return false;
  const shortMonth = fullMonth.slice(0, 3);
  const dayStr = String(feastDay);
  const paddedDay = dayStr.padStart(2, '0');
  const monthStr = String(feastMonth);
  const paddedMonth = monthStr.padStart(2, '0');

  const variants = [
    `${fullMonth} ${dayStr}`,
    `${dayStr} ${fullMonth}`,
    `${shortMonth} ${dayStr}`,
    `${dayStr} ${shortMonth}`,
    `${monthStr}/${dayStr}`,
    `${paddedMonth}-${paddedDay}`,
  ];

  return variants.some((v) => v.includes(needle));
}
