import { z } from 'zod';
import { slugifySaintName } from '@/lib/saints/format';
import type { NovenaDayEntry } from '@/lib/supabase/database.types';

export const MAX_DAYS_BY_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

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

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const PORTRAIT_UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/;
export const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
export const DEFAULT_NOVENA_CLOSING =
  'Pray one Our Father, one Hail Mary and one Glory Be.';

/**
 * Generates a unique lowercase ASCII slug from a desired slug or saint/prayer name,
 * appending `-2`, `-3`, ... on case-insensitive collision.
 */
export function resolveUniqueSlug(
  desiredSlugOrName: string,
  existingSlugs: Iterable<string>,
  fallback = 'saint',
): string {
  const baseSlug =
    slugifySaintName(desiredSlugOrName) || slugifySaintName(fallback) || 'saint';

  const taken = new Set<string>();
  for (const slug of existingSlugs) {
    const normalized = slug.trim().toLowerCase();
    if (normalized) {
      taken.add(normalized);
    }
  }

  if (!taken.has(baseSlug)) {
    return baseSlug;
  }

  let suffix = 2;
  while (taken.has(`${baseSlug}-${suffix}`)) {
    suffix += 1;
  }
  return `${baseSlug}-${suffix}`;
}

/**
 * Deduplicates prayer slugs within a single saint using `resolveUniqueSlug`.
 */
export function deduplicatePrayerSlugs<T extends { slug: string; title: string }>(
  prayers: readonly T[],
): T[] {
  const used = new Set<string>();
  return prayers.map((prayer, index) => {
    const candidate = prayer.slug.trim() || prayer.title.trim() || `prayer-${index + 1}`;
    const uniqueSlug = resolveUniqueSlug(candidate, used, `prayer-${index + 1}`);
    used.add(uniqueSlug);
    return {
      ...prayer,
      slug: uniqueSlug,
    };
  });
}

function nullableTrimmedString(maxLen?: number, label = 'Field') {
  const base = maxLen
    ? z.string().max(maxLen, `${label} must be ${maxLen} characters or fewer.`)
    : z.string();

  return z
    .preprocess(
      (val) => (typeof val === 'string' ? val.trim() : val),
      base.nullable().optional(),
    )
    .transform((val) => (val && val.length > 0 ? val : null));
}

const OptionalUuidSchema = z
  .preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
    z.string().uuid('Invalid saint ID.').nullable().optional(),
  )
  .transform((val) => val ?? undefined);

const OptionalHttpsUrlSchema = z
  .preprocess(
    (val) => (typeof val === 'string' ? val.trim() : val),
    z.string().nullable().optional(),
  )
  .transform((val, ctx) => {
    if (!val || val.length === 0) {
      return null;
    }

    try {
      const parsed = new URL(val);
      if (parsed.protocol !== 'https:') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Source URL must start with https://.',
        });
        return z.NEVER;
      }
      return val.startsWith('https://') ? val : parsed.toString();
    } catch {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Source URL must be a valid https:// web address.',
      });
      return z.NEVER;
    }
  });

const DraftPortraitPathSchema = z
  .preprocess(
    (val) => {
      if (typeof val !== 'string') return val;
      const trimmed = val.trim();
      return trimmed.length === 0 ? null : trimmed;
    },
    z
      .string()
      .regex(
        PORTRAIT_UUID_PATTERN,
        'Portrait path must be an immutable <uuid>.jpg file.',
      )
      .nullable()
      .optional(),
  )
  .transform((val) => val ?? null);

const PublishedPortraitPathSchema = z
  .string({
    required_error: 'Upload a portrait photo before publishing.',
    invalid_type_error: 'Upload a portrait photo before publishing.',
  })
  .trim()
  .regex(PORTRAIT_UUID_PATTERN, 'Upload a portrait photo before publishing.');

export const SaintPrayerInputSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1, 'Prayer slug is required.')
    .max(120, 'Prayer slug must be 120 characters or fewer.')
    .regex(SLUG_PATTERN, 'Prayer slug must use lowercase letters, numbers, and hyphens.'),
  title: z
    .string()
    .trim()
    .min(1, 'Prayer title is required.')
    .max(160, 'Prayer title must be 160 characters or fewer.'),
  kind: z
    .preprocess(
      (val) => (typeof val === 'string' ? val.trim() : val),
      z.string().max(80, 'Prayer kind must be 80 characters or fewer.').nullable().optional(),
    )
    .transform((val) => (val && val.length > 0 ? val : 'Prayer')),
  note: nullableTrimmedString(300, 'Prayer note'),
  text: z
    .array(z.string().trim().min(1, 'Prayer lines cannot be blank.'))
    .min(1, 'Each prayer must include at least one line or paragraph.'),
});

export const NovenaDayEntrySchema = z.object({
  theme: z
    .string()
    .trim()
    .min(1, 'Each novena day needs a theme.')
    .max(160, 'Day theme must be 160 characters or fewer.'),
  text: z
    .string()
    .trim()
    .min(1, 'Each novena day needs reflection text.'),
});

export const SaintNovenaInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Novena title is required.')
    .max(160, 'Novena title must be 160 characters or fewer.'),
  whenPrayed: nullableTrimmedString(180, 'When prayed'),
  opening: z
    .array(z.string().trim().min(1, 'Opening prayer lines cannot be blank.'))
    .min(1, 'Novena needs at least one opening prayer paragraph.'),
  closing: z
    .array(z.string().trim().min(1, 'Closing prayer lines cannot be blank.'))
    .min(1, 'Novena needs at least one closing prayer paragraph.')
    .default([DEFAULT_NOVENA_CLOSING]),
  invocation: z
    .string()
    .trim()
    .min(1, 'Novena invocation is required.')
    .max(200, 'Novena invocation must be 200 characters or fewer.'),
  days: z
    .array(NovenaDayEntrySchema)
    .length(9, 'A novena must have exactly 9 days.'),
});

const SaintSharedFields = {
  id: OptionalUuidSchema,
  slug: z
    .string()
    .trim()
    .min(1, 'Slug is required.')
    .max(120, 'Slug must be 120 characters or fewer.')
    .regex(SLUG_PATTERN, 'Slug must use lowercase letters, numbers, and hyphens.'),
  name: z
    .string()
    .trim()
    .min(2, 'Saint name must be at least 2 characters.')
    .max(120, 'Saint name must be 120 characters or fewer.'),
  subtitle: nullableTrimmedString(180, 'Subtitle'),
  feastMonth: z
    .number({
      required_error: 'Feast month is required.',
      invalid_type_error: 'Feast month must be a number between 1 and 12.',
    })
    .int('Feast month must be a whole number.')
    .min(1, 'Feast month must be between 1 and 12.')
    .max(12, 'Feast month must be between 1 and 12.'),
  feastDay: z
    .number({
      required_error: 'Feast day is required.',
      invalid_type_error: 'Feast day must be a number between 1 and 31.',
    })
    .int('Feast day must be a whole number.')
    .min(1, 'Feast day must be at least 1.')
    .max(31, 'Feast day cannot exceed 31.'),
  rank: nullableTrimmedString(60, 'Feast rank'),
  lived: nullableTrimmedString(80, 'Lived'),
  patronOf: z
    .array(z.string())
    .optional()
    .default([])
    .transform((items) => items.map((item) => item.trim()).filter(Boolean)),
  honours: nullableTrimmedString(180, 'Honours'),
  teaser: nullableTrimmedString(240, 'Teaser'),
  messageQuote: nullableTrimmedString(undefined, 'Quote'),
  messageSource: nullableTrimmedString(undefined, 'Quote source'),
  messageText: nullableTrimmedString(undefined, 'Message reflection'),
  portraitAlt: z
    .string()
    .trim()
    .max(240, 'Portrait alt text must be 240 characters or fewer.')
    .optional()
    .default(''),
  portraitCredit: nullableTrimmedString(undefined, 'Portrait credit'),
  portraitPosX: z
    .number()
    .int('Portrait horizontal focal point must be a whole number.')
    .min(0, 'Portrait focal point must be between 0 and 100.')
    .max(100, 'Portrait focal point must be between 0 and 100.')
    .optional()
    .default(50),
  portraitPosY: z
    .number()
    .int('Portrait vertical focal point must be a whole number.')
    .min(0, 'Portrait focal point must be between 0 and 100.')
    .max(100, 'Portrait focal point must be between 0 and 100.')
    .optional()
    .default(20),
  tintPrimary: z
    .string()
    .trim()
    .regex(HEX_COLOR_PATTERN, 'Primary tint must be a 6-digit hex color.')
    .optional()
    .default('#0a2a59'),
  tintSecondary: z
    .string()
    .trim()
    .regex(HEX_COLOR_PATTERN, 'Secondary tint must be a 6-digit hex color.')
    .optional()
    .default('#1c4478'),
  sourceUrl: OptionalHttpsUrlSchema,
  prayers: z.array(SaintPrayerInputSchema).optional().default([]),
  novena: SaintNovenaInputSchema.nullable().optional().default(null),
};

const SaintDraftBaseSchema = z.object({
  ...SaintSharedFields,
  status: z.literal('draft'),
  background: z
    .string()
    .trim()
    .optional()
    .default(''),
  life: z
    .array(z.string())
    .optional()
    .default([])
    .transform((items) => items.map((item) => item.trim()).filter(Boolean)),
  portraitPath: DraftPortraitPathSchema,
});

const SaintPublishBaseSchema = z.object({
  ...SaintSharedFields,
  status: z.literal('published'),
  background: z
    .string()
    .trim()
    .min(20, 'Background story must be at least 20 characters before publishing.'),
  life: z
    .array(z.string().trim().min(1, 'Life paragraphs cannot be blank.'))
    .min(1, 'Add at least one "Their life" paragraph before publishing.'),
  portraitPath: PublishedPortraitPathSchema,
});

function refineCalendarAndPrayerSlugs(
  data: {
    feastMonth: number;
    feastDay: number;
    prayers: Array<{ slug: string }>;
  },
  ctx: z.RefinementCtx,
) {
  const maxDay = MAX_DAYS_BY_MONTH[data.feastMonth - 1];
  if (maxDay !== undefined && data.feastDay > maxDay) {
    const monthName = MONTH_NAMES[data.feastMonth - 1] ?? 'That month';
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['feastDay'],
      message: `${monthName} only has ${maxDay} days.`,
    });
  }

  const seenPrayerSlugs = new Set<string>();
  data.prayers.forEach((prayer, index) => {
    const normalized = prayer.slug.trim().toLowerCase();
    if (seenPrayerSlugs.has(normalized)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['prayers', index, 'slug'],
        message: `Duplicate prayer slug "${prayer.slug}". Each prayer must have a unique slug.`,
      });
    } else {
      seenPrayerSlugs.add(normalized);
    }
  });
}

export const SaintDraftSchema = SaintDraftBaseSchema.superRefine(
  refineCalendarAndPrayerSlugs,
);

export const SaintPublishSchema = SaintPublishBaseSchema.superRefine(
  refineCalendarAndPrayerSlugs,
);

export const SaveSaintInputSchema = z
  .discriminatedUnion('status', [SaintDraftBaseSchema, SaintPublishBaseSchema])
  .superRefine(refineCalendarAndPrayerSlugs);

export const SaveSaintPayloadSchema = SaveSaintInputSchema;

export type SaintPrayerInput = z.infer<typeof SaintPrayerInputSchema>;
export type SaintNovenaInput = Omit<z.infer<typeof SaintNovenaInputSchema>, 'days'> & {
  days: NovenaDayEntry[];
};
export type SaveSaintInput = z.infer<typeof SaveSaintInputSchema>;

/**
 * Formats the first Zod validation error into a single readable curator message.
 */
export function formatZodActionError(error: z.ZodError): string {
  const firstIssue = error.issues[0];
  return firstIssue?.message || 'Please check the highlighted fields and try again.';
}
