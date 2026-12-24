import { matchesFeastQuery } from '@/lib/saints/format';
import { daysUntilFeast, type CalendarDateParts } from '@/lib/saints/rotation';

export type SaintsBrowseMode = 'month' | 'upcoming' | 'az';

export type SaintPrayerFilterKind = 'all' | 'written' | 'missal' | 'intercession';

export const FULL_MONTH_NAMES = [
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

const FEAST_MONTH_NAMES = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
] as const;

export interface SaintsLibraryFilterOptions {
  query?: string;
  month?: number | null;
  patronage?: string | null;
}

export interface IndexedSaintsFilterOptions<T extends FilterableSaintItem>
  extends SaintsLibraryFilterOptions {
  includeSlug?: boolean;
  predicate?: (saint: T) => boolean;
}

export interface FilterableSaintItem {
  name: string;
  slug?: string;
  subtitle: string | null;
  patron_of: readonly string[];
  feast_month: number;
  feast_day: number;
}

export interface IndexedSaint<T extends FilterableSaintItem = FilterableSaintItem> {
  item: T;
  normalizedName: string;
  normalizedSlug: string;
  normalizedSubtitle: string;
  normalizedPatronageExact: string[];
  normalizedPatronageSearch: string[];
  feastVariants: string[];
}

export interface FilterableSaintPrayerItem {
  title: string;
  kind: string;
  note: string | null;
}

export interface FilterableSaintPrayerGroup<
  TPrayer extends FilterableSaintPrayerItem = FilterableSaintPrayerItem,
> {
  saint: { name: string };
  prayers: TPrayer[];
}

export interface IndexedSaintPrayerEntry<
  TPrayer extends FilterableSaintPrayerItem = FilterableSaintPrayerItem,
> {
  prayer: TPrayer;
  normalizedTitle: string;
  normalizedKind: string;
  normalizedNote: string;
}

export interface IndexedSaintPrayerGroup<
  TPrayer extends FilterableSaintPrayerItem = FilterableSaintPrayerItem,
  TGroup extends FilterableSaintPrayerGroup<TPrayer> = FilterableSaintPrayerGroup<TPrayer>,
> {
  group: TGroup;
  normalizedSaintName: string;
  prayers: IndexedSaintPrayerEntry<TPrayer>[];
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function buildFeastSearchVariants(feastMonth: number, feastDay: number): string[] {
  const fullMonth = FEAST_MONTH_NAMES[feastMonth - 1];
  if (!fullMonth) return [];

  const shortMonth = fullMonth.slice(0, 3);
  const dayStr = String(feastDay);
  const paddedDay = dayStr.padStart(2, '0');
  const monthStr = String(feastMonth);
  const paddedMonth = monthStr.padStart(2, '0');

  return [
    `${fullMonth} ${dayStr}`,
    `${dayStr} ${fullMonth}`,
    `${shortMonth} ${dayStr}`,
    `${dayStr} ${shortMonth}`,
    `${monthStr}/${dayStr}`,
    `${paddedMonth}-${paddedDay}`,
  ];
}

const SORT_PREFIX_PATTERN =
  /^(?:Pope\s+Saint|Saints|Saint|St\.?|Blessed|Bl\.?|Venerable|Ven\.?|The)\s+/i;

/**
 * Computes a diacritic-insensitive alphabetical sort key that strips leading
 * liturgical honorifics while preserving "Our Lady of ..." under "O".
 */
export function getSaintSortKey(name: string): string {
  const trimmed = name.trim();
  const stripped = trimmed.replace(SORT_PREFIX_PATTERN, '').trim();
  return normalizeSearchText(stripped || trimmed);
}

/**
 * Returns the uppercase initial letter (A–Z, or '#' fallback) from `getSaintSortKey`.
 */
export function getSaintInitialLetter(name: string): string {
  const firstChar = getSaintSortKey(name).charAt(0);
  if (firstChar >= 'a' && firstChar <= 'z') {
    return firstChar.toUpperCase();
  }
  return '#';
}

export interface SaintMonthGroup<T extends FilterableSaintItem = FilterableSaintItem> {
  month: number;
  label: string;
  saints: T[];
}

/**
 * Groups saints by feast month (only populated months emitted), ordered circularly
 * from `startMonth` (1..12). Saints inside each month are sorted chronologically by day.
 */
export function groupSaintsByMonth<T extends FilterableSaintItem>(
  saints: readonly T[],
  startMonth: number,
): SaintMonthGroup<T>[] {
  const buckets = new Map<number, T[]>();
  for (const saint of saints) {
    if (saint.feast_month < 1 || saint.feast_month > 12) continue;
    const existing = buckets.get(saint.feast_month);
    if (existing) {
      existing.push(saint);
    } else {
      buckets.set(saint.feast_month, [saint]);
    }
  }

  const normalizedStart =
    Number.isInteger(startMonth) && startMonth >= 1 && startMonth <= 12 ? startMonth : 1;

  const groups: SaintMonthGroup<T>[] = [];
  for (let offset = 0; offset < 12; offset += 1) {
    const month = ((normalizedStart - 1 + offset) % 12) + 1;
    const items = buckets.get(month);
    if (!items || items.length === 0) continue;

    items.sort(
      (a, b) =>
        a.feast_day - b.feast_day ||
        getSaintSortKey(a.name).localeCompare(getSaintSortKey(b.name)),
    );

    groups.push({
      month,
      label: FULL_MONTH_NAMES[month - 1] ?? `Month ${month}`,
      saints: items,
    });
  }

  return groups;
}

/**
 * Returns a new array sorted according to the selected Saints Library browse mode.
 */
export function sortSaintsForBrowseMode<T extends FilterableSaintItem>(
  saints: readonly T[],
  mode: SaintsBrowseMode,
  activeDate: CalendarDateParts,
): T[] {
  const copy = [...saints];

  if (mode === 'upcoming') {
    copy.sort(
      (a, b) =>
        daysUntilFeast({ month: a.feast_month, day: a.feast_day }, activeDate) -
          daysUntilFeast({ month: b.feast_month, day: b.feast_day }, activeDate) ||
        getSaintSortKey(a.name).localeCompare(getSaintSortKey(b.name)),
    );
    return copy;
  }

  if (mode === 'az') {
    copy.sort(
      (a, b) =>
        getSaintSortKey(a.name).localeCompare(getSaintSortKey(b.name)) ||
        a.feast_month - b.feast_month ||
        a.feast_day - b.feast_day,
    );
    return copy;
  }

  copy.sort(
    (a, b) =>
      a.feast_month - b.feast_month ||
      a.feast_day - b.feast_day ||
      getSaintSortKey(a.name).localeCompare(getSaintSortKey(b.name)),
  );
  return copy;
}

/**
 * Counts saints per populated feast month (`1..12`).
 */
export function countSaintsByMonth(
  saints: readonly Pick<FilterableSaintItem, 'feast_month'>[],
): Record<number, number> {
  const counts: Record<number, number> = {};
  for (const saint of saints) {
    if (saint.feast_month >= 1 && saint.feast_month <= 12) {
      counts[saint.feast_month] = (counts[saint.feast_month] ?? 0) + 1;
    }
  }
  return counts;
}

/**
 * Returns unique sorted initial letters ('A'..'Z', '#' last) present across `saints`.
 */
export function deriveInitialLetters(
  saints: readonly Pick<FilterableSaintItem, 'name'>[],
): string[] {
  const letters = new Set<string>();
  for (const saint of saints) {
    letters.add(getSaintInitialLetter(saint.name));
  }
  return Array.from(letters).sort((a, b) => {
    if (a === b) return 0;
    if (a === '#') return 1;
    if (b === '#') return -1;
    return a.localeCompare(b);
  });
}

export function formatCountdownLabel(daysUntil: number): string {
  if (daysUntil === 0) return 'Feast day today';
  if (daysUntil === 1) return 'Feast day tomorrow';
  return `Feast in ${daysUntil} days`;
}

/**
 * Collects unique non-empty trimmed patronage tags across published saints, sorted alphabetically.
 */
export function derivePatronageTags(
  saints: readonly Pick<FilterableSaintItem, 'patron_of'>[],
): string[] {
  const tags = new Set<string>();
  for (const saint of saints) {
    for (const rawTag of saint.patron_of) {
      const trimmed = rawTag.trim();
      if (trimmed) {
        tags.add(trimmed);
      }
    }
  }
  return Array.from(tags).sort((a, b) => a.localeCompare(b));
}

/**
 * Pre-normalizes saint metadata once so keystroke filtering avoids repeated Unicode NFKD work.
 */
export function buildSaintSearchIndex<T extends FilterableSaintItem>(
  saints: readonly T[],
): IndexedSaint<T>[] {
  return saints.map((item) => ({
    item,
    normalizedName: normalizeSearchText(item.name),
    normalizedSlug: typeof item.slug === 'string' ? normalizeSearchText(item.slug) : '',
    normalizedSubtitle: item.subtitle ? normalizeSearchText(item.subtitle) : '',
    normalizedPatronageExact: item.patron_of.map((tag) => tag.trim().toLowerCase()),
    normalizedPatronageSearch: item.patron_of.map((tag) => normalizeSearchText(tag)),
    feastVariants: buildFeastSearchVariants(item.feast_month, item.feast_day),
  }));
}

/**
 * Filters a pre-normalized saint search index by month, patronage, optional predicate, and query.
 */
export function filterIndexedSaints<T extends FilterableSaintItem>(
  indexedSaints: readonly IndexedSaint<T>[],
  options: IndexedSaintsFilterOptions<T>,
): T[] {
  const monthFilter =
    options.month && options.month >= 1 && options.month <= 12 ? options.month : null;
  const patronageFilter = options.patronage?.trim().toLowerCase() || null;
  const cleanQuery = options.query?.trim() || '';
  const lowerQuery = cleanQuery.toLowerCase();
  const normalizedQuery = cleanQuery ? normalizeSearchText(cleanQuery) : '';
  const includeSlug = options.includeSlug === true;
  const predicate = options.predicate;

  const results: T[] = [];

  for (const entry of indexedSaints) {
    const saint = entry.item;

    if (predicate && !predicate(saint)) {
      continue;
    }

    if (monthFilter !== null && saint.feast_month !== monthFilter) {
      continue;
    }

    if (patronageFilter !== null && !entry.normalizedPatronageExact.includes(patronageFilter)) {
      continue;
    }

    if (!normalizedQuery) {
      results.push(saint);
      continue;
    }

    if (
      entry.normalizedName.includes(normalizedQuery) ||
      (includeSlug && entry.normalizedSlug.includes(normalizedQuery)) ||
      (entry.normalizedSubtitle && entry.normalizedSubtitle.includes(normalizedQuery)) ||
      entry.normalizedPatronageSearch.some((tag) => tag.includes(normalizedQuery)) ||
      entry.feastVariants.some((variant) => variant.includes(lowerQuery))
    ) {
      results.push(saint);
    }
  }

  return results;
}

/**
 * Filters the Saints Library catalog by feast month, patronage chip, and
 * diacritic-insensitive search across name, subtitle, patronage, and feast dates.
 */
export function filterSaintsCatalog<T extends FilterableSaintItem>(
  saints: readonly T[],
  options: SaintsLibraryFilterOptions,
): T[] {
  const monthFilter =
    options.month && options.month >= 1 && options.month <= 12 ? options.month : null;
  const patronageFilter = options.patronage?.trim().toLowerCase() || null;
  const cleanQuery = options.query?.trim() || '';
  const normalizedQuery = cleanQuery ? normalizeSearchText(cleanQuery) : '';

  return saints.filter((saint) => {
    if (monthFilter !== null && saint.feast_month !== monthFilter) {
      return false;
    }

    if (
      patronageFilter !== null &&
      !saint.patron_of.some((tag) => tag.trim().toLowerCase() === patronageFilter)
    ) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    if (normalizeSearchText(saint.name).includes(normalizedQuery)) {
      return true;
    }

    if (saint.subtitle && normalizeSearchText(saint.subtitle).includes(normalizedQuery)) {
      return true;
    }

    if (saint.patron_of.some((tag) => normalizeSearchText(tag).includes(normalizedQuery))) {
      return true;
    }

    return matchesFeastQuery(saint.feast_month, saint.feast_day, cleanQuery);
  });
}

/**
 * Pre-normalizes saint prayer groups once for responsive main-thread filtering.
 */
export function buildSaintPrayerGroupSearchIndex<
  TPrayer extends FilterableSaintPrayerItem,
  TGroup extends FilterableSaintPrayerGroup<TPrayer>,
>(groups: readonly TGroup[]): IndexedSaintPrayerGroup<TPrayer, TGroup>[] {
  return groups.map((group) => ({
    group,
    normalizedSaintName: normalizeSearchText(group.saint.name),
    prayers: group.prayers.map((prayer) => ({
      prayer,
      normalizedTitle: normalizeSearchText(prayer.title),
      normalizedKind: normalizeSearchText(prayer.kind),
      normalizedNote: prayer.note ? normalizeSearchText(prayer.note) : '',
    })),
  }));
}

/**
 * Filters a pre-normalized saint prayer group index across saint name, title, kind, and note.
 */
export function filterIndexedSaintPrayerGroups<
  TPrayer extends FilterableSaintPrayerItem,
  TGroup extends FilterableSaintPrayerGroup<TPrayer>,
>(indexedGroups: readonly IndexedSaintPrayerGroup<TPrayer, TGroup>[], query: string): TGroup[] {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    return indexedGroups.map((entry) => entry.group);
  }

  const needle = normalizeSearchText(cleanQuery);
  const filtered: TGroup[] = [];

  for (const entry of indexedGroups) {
    if (entry.normalizedSaintName.includes(needle)) {
      filtered.push(entry.group);
      continue;
    }

    const matchingPrayers: TPrayer[] = [];
    for (const prayerEntry of entry.prayers) {
      if (
        prayerEntry.normalizedTitle.includes(needle) ||
        prayerEntry.normalizedKind.includes(needle) ||
        (prayerEntry.normalizedNote && prayerEntry.normalizedNote.includes(needle))
      ) {
        matchingPrayers.push(prayerEntry.prayer);
      }
    }

    if (matchingPrayers.length > 0) {
      filtered.push({
        ...entry.group,
        prayers: matchingPrayers,
      });
    }
  }

  return filtered;
}

/**
 * Diacritic-insensitive NFKD filter across saint name, prayer title, kind, and note.
 */
export function groupAndFilterSaintPrayers<
  TPrayer extends FilterableSaintPrayerItem,
  TGroup extends FilterableSaintPrayerGroup<TPrayer>,
>(groups: readonly TGroup[], query: string): TGroup[] {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    return [...groups];
  }

  const needle = normalizeSearchText(cleanQuery);
  const filtered: TGroup[] = [];

  for (const group of groups) {
    if (normalizeSearchText(group.saint.name).includes(needle)) {
      filtered.push(group);
      continue;
    }

    const matchingPrayers = group.prayers.filter((prayer) => {
      if (normalizeSearchText(prayer.title).includes(needle)) return true;
      if (normalizeSearchText(prayer.kind).includes(needle)) return true;
      if (prayer.note && normalizeSearchText(prayer.note).includes(needle)) return true;
      return false;
    });

    if (matchingPrayers.length > 0) {
      filtered.push({
        ...group,
        prayers: matchingPrayers,
      });
    }
  }

  return filtered;
}

/**
 * Classifies a saint prayer's `kind` attribution into one of the three Prayers hub
 * filter buckets: Roman Missal collects, written/traditional saint prayers, or
 * general intercessory prayers.
 */
export function classifySaintPrayerKind(kind: string): Exclude<SaintPrayerFilterKind, 'all'> {
  const normalized = kind.trim().toLowerCase();
  if (normalized.includes('roman missal')) {
    return 'missal';
  }
  if (normalized === 'prayer') {
    return 'intercession';
  }
  return 'written';
}

export interface FilterableDailyPrayerItem {
  title: string;
  kind: string;
  note: string | null;
  category: string;
}

/**
 * Filters daily prayers by optional category and diacritic-insensitive search across
 * title, kind, and note.
 */
export function filterDailyPrayers<T extends FilterableDailyPrayerItem>(
  prayers: readonly T[],
  options: { category?: string | null; query?: string },
): T[] {
  const categoryFilter = options.category?.trim().toLowerCase() || null;
  const cleanQuery = options.query?.trim() || '';
  const needle = cleanQuery ? normalizeSearchText(cleanQuery) : '';

  return prayers.filter((prayer) => {
    if (categoryFilter && prayer.category.toLowerCase() !== categoryFilter) {
      return false;
    }
    if (!needle) {
      return true;
    }
    if (normalizeSearchText(prayer.title).includes(needle)) return true;
    if (normalizeSearchText(prayer.kind).includes(needle)) return true;
    if (prayer.note && normalizeSearchText(prayer.note).includes(needle)) return true;
    return false;
  });
}

export interface FilterableNovenaItem {
  title: string;
  subtitle?: string | null;
  whenPrayed?: string | null;
  saint?: { name: string };
}

/**
 * Diacritic-insensitive filter for standalone and saint-linked novenas.
 */
export function filterNovenas<T extends FilterableNovenaItem>(
  items: readonly T[],
  query: string,
): T[] {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    return [...items];
  }
  const needle = normalizeSearchText(cleanQuery);

  return items.filter((item) => {
    if (normalizeSearchText(item.title).includes(needle)) return true;
    if (item.subtitle && normalizeSearchText(item.subtitle).includes(needle)) return true;
    if (item.whenPrayed && normalizeSearchText(item.whenPrayed).includes(needle)) return true;
    if (item.saint && normalizeSearchText(item.saint.name).includes(needle)) return true;
    return false;
  });
}

/**
 * Sorts saint prayer groups placing Today's Saint first, then alphabetically by
 * honorific-stripped saint name (`getSaintSortKey`).
 */
export function sortSaintPrayerGroupsForHub<
  T extends {
    saint: { name: string; feast_month: number; feast_day: number };
    isSaintOfTheDay?: boolean;
  },
>(groups: readonly T[]): T[] {
  return [...groups].sort((a, b) => {
    const aToday = a.isSaintOfTheDay ? 1 : 0;
    const bToday = b.isSaintOfTheDay ? 1 : 0;
    if (aToday !== bToday) return bToday - aToday;

    return (
      getSaintSortKey(a.saint.name).localeCompare(getSaintSortKey(b.saint.name)) ||
      a.saint.feast_month - b.saint.feast_month ||
      a.saint.feast_day - b.saint.feast_day
    );
  });
}

/**
 * Filters a pre-normalized saint prayer group index by prayer kind bucket and
 * diacritic-insensitive query across saint name, title, kind, and note.
 */
export function filterIndexedSaintPrayerGroupsByKind<
  TPrayer extends FilterableSaintPrayerItem,
  TGroup extends FilterableSaintPrayerGroup<TPrayer>,
>(
  indexedGroups: readonly IndexedSaintPrayerGroup<TPrayer, TGroup>[],
  query: string,
  filterKind: SaintPrayerFilterKind,
): TGroup[] {
  if (filterKind === 'all') {
    return filterIndexedSaintPrayerGroups(indexedGroups, query);
  }

  const cleanQuery = query.trim();
  const needle = cleanQuery ? normalizeSearchText(cleanQuery) : '';
  const filtered: TGroup[] = [];

  for (const entry of indexedGroups) {
    const kindMatchedEntries = entry.prayers.filter(
      (prayerEntry) => classifySaintPrayerKind(prayerEntry.prayer.kind) === filterKind,
    );
    if (kindMatchedEntries.length === 0) continue;

    if (!needle || entry.normalizedSaintName.includes(needle)) {
      filtered.push({
        ...entry.group,
        prayers: kindMatchedEntries.map((p) => p.prayer),
      });
      continue;
    }

    const matchingPrayers: TPrayer[] = [];
    for (const prayerEntry of kindMatchedEntries) {
      if (
        prayerEntry.normalizedTitle.includes(needle) ||
        prayerEntry.normalizedKind.includes(needle) ||
        (prayerEntry.normalizedNote && prayerEntry.normalizedNote.includes(needle))
      ) {
        matchingPrayers.push(prayerEntry.prayer);
      }
    }

    if (matchingPrayers.length > 0) {
      filtered.push({
        ...entry.group,
        prayers: matchingPrayers,
      });
    }
  }

  return filtered;
}
