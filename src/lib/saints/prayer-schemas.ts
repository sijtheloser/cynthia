import { z } from 'zod';
import { slugifySaintName } from '@/lib/saints/format';
import type { Database } from '@/lib/supabase/database.types';

export const DAILY_PRAYER_CATEGORIES = ['morning', 'evening', 'devotion', 'common'] as const;

export type DailyPrayerCategory = (typeof DAILY_PRAYER_CATEGORIES)[number];

export const DAILY_PRAYER_CATEGORY_META: Record<
  DailyPrayerCategory,
  { label: string; shortLabel: string; eyebrow: string }
> = {
  morning: {
    label: 'Morning Prayers',
    shortLabel: 'Morning',
    eyebrow: 'Morning Prayer',
  },
  evening: {
    label: 'Evening Prayers',
    shortLabel: 'Evening',
    eyebrow: 'Evening Prayer',
  },
  devotion: {
    label: 'Catholic Devotions',
    shortLabel: 'Devotions',
    eyebrow: 'Catholic Devotion',
  },
  common: {
    label: 'Common Prayers',
    shortLabel: 'Common',
    eyebrow: 'Common Prayer',
  },
};

export const PRAYER_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Persisted solely for title-only drafts so Postgres `cardinality(text) >= 1`
 * stays satisfied while the editor strips it on reopen.
 */
export const DRAFT_PRAYER_PLACEHOLDER = '(Draft prayer text pending)';

export type DailyPrayerRow = Database['public']['Tables']['daily_prayers']['Row'];

export interface AdminDailyPrayerListItem {
  id: string;
  slug: string;
  title: string;
  category: DailyPrayerCategory;
  kind: string;
  note: string | null;
  sort_order: number;
  status: 'draft' | 'published';
  published_at: string | null;
  updated_at: string;
}

export interface AdminDailyPrayerEditorRecord {
  id: string;
  slug: string;
  title: string;
  category: DailyPrayerCategory;
  kind: string;
  note: string | null;
  text: string[];
  sort_order: number;
  status: 'draft' | 'published';
  published_at: string | null;
}

export function resolveUniquePrayerSlug(
  desiredSlugOrTitle: string,
  existingSlugs: Iterable<string>,
): string {
  const normalizedExisting = new Set<string>();
  for (const existing of existingSlugs) {
    const clean = existing.trim().toLowerCase();
    if (clean) {
      normalizedExisting.add(clean);
    }
  }

  const base = slugifySaintName(desiredSlugOrTitle) || 'prayer';
  if (!normalizedExisting.has(base)) {
    return base;
  }

  let suffix = 2;
  while (normalizedExisting.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  return `${base}-${suffix}`;
}

export function parsePrayerLinesInput(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function formatPrayerLinesForEditor(lines: readonly string[]): string {
  const cleaned = lines.map((line) => line.trim()).filter((line) => line.length > 0);

  if (cleaned.length === 1 && cleaned[0] === DRAFT_PRAYER_PLACEHOLDER) {
    return '';
  }

  return cleaned.join('\n');
}

function normalizeSubmittedPrayerLines(lines: readonly string[]): string[] {
  return lines
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && line !== DRAFT_PRAYER_PLACEHOLDER);
}

const BaseDailyPrayerFields = {
  id: z.string().uuid('Invalid prayer ID.').optional(),
  slug: z
    .string()
    .trim()
    .regex(
      PRAYER_SLUG_PATTERN,
      'Slug must use lowercase letters, numbers, and hyphens only.',
    ),
  title: z
    .string()
    .trim()
    .min(2, 'Title must be at least 2 characters.')
    .max(160, 'Title must be 160 characters or fewer.'),
  category: z.enum(DAILY_PRAYER_CATEGORIES),
  kind: z
    .string()
    .trim()
    .min(1, 'Kind or attribution is required.')
    .max(80, 'Kind must be 80 characters or fewer.')
    .default('Traditional'),
  note: z
    .string()
    .trim()
    .max(300, 'Note must be 300 characters or fewer.')
    .nullable()
    .optional()
    .transform((value) => {
      if (!value) return null;
      return value.length > 0 ? value : null;
    }),
  sortOrder: z
    .number()
    .int('Sort order must be a whole number.')
    .min(-9999, 'Sort order must be -9999 or greater.')
    .max(9999, 'Sort order must be 9999 or less.')
    .default(0),
};

export const DailyPrayerDraftSchema = z.object({
  ...BaseDailyPrayerFields,
  status: z.literal('draft'),
  text: z.array(z.string()).transform(normalizeSubmittedPrayerLines),
});

export const DailyPrayerPublishSchema = z.object({
  ...BaseDailyPrayerFields,
  status: z.literal('published'),
  text: z
    .array(z.string())
    .transform(normalizeSubmittedPrayerLines)
    .pipe(z.array(z.string()).min(1, 'Add at least one line of prayer text before publishing.')),
});

export const SaveDailyPrayerInputSchema = z.discriminatedUnion('status', [
  DailyPrayerDraftSchema,
  DailyPrayerPublishSchema,
]);

export type SaveDailyPrayerInput = z.input<typeof SaveDailyPrayerInputSchema>;
export type ParsedSaveDailyPrayerInput = z.output<typeof SaveDailyPrayerInputSchema>;

export const DailyPrayerIdInputSchema = z.object({
  id: z.string().uuid('Invalid prayer ID.'),
});

export const ReorderDailyPrayerInputSchema = z.object({
  id: z.string().uuid('Invalid prayer ID.'),
  direction: z.enum(['up', 'down']),
});
