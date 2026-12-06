import { z } from 'zod';
import {
  DEFAULT_NOVENA_CLOSING,
  NovenaDayEntrySchema,
  resolveUniqueSlug,
  SLUG_PATTERN,
} from '@/lib/saints/schemas';
import type { Database, NovenaDayEntry } from '@/lib/supabase/database.types';

export type StandaloneNovenaRow = Database['public']['Tables']['standalone_novenas']['Row'];

function nullableTrimmedString(maxLen: number, label: string) {
  return z
    .preprocess(
      (val) => (typeof val === 'string' ? val.trim() : val),
      z
        .string()
        .max(maxLen, `${label} must be ${maxLen} characters or fewer.`)
        .nullable()
        .optional(),
    )
    .transform((val) => (val && val.length > 0 ? val : null));
}

const OptionalStandaloneNovenaIdSchema = z
  .preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
    z.string().uuid('Invalid novena ID.').nullable().optional(),
  )
  .transform((val) => val ?? undefined);

/**
 * Generates a unique lowercase ASCII slug for a standalone novena,
 * appending `-2`, `-3`, ... on case-insensitive collision.
 */
export function resolveUniqueStandaloneNovenaSlug(
  desiredSlugOrTitle: string,
  existingSlugs: Iterable<string>,
): string {
  return resolveUniqueSlug(desiredSlugOrTitle, existingSlugs, 'novena');
}

export const DraftNovenaDayEntrySchema = z.object({
  theme: z
    .string()
    .trim()
    .max(160, 'Day theme must be 160 characters or fewer.')
    .optional()
    .default(''),
  text: z.string().trim().optional().default(''),
});

const StandaloneNovenaSharedFields = {
  id: OptionalStandaloneNovenaIdSchema,
  slug: z
    .string()
    .trim()
    .min(1, 'Slug is required.')
    .max(120, 'Slug must be 120 characters or fewer.')
    .regex(SLUG_PATTERN, 'Slug must use lowercase letters, numbers, and hyphens.'),
  title: z
    .string()
    .trim()
    .min(2, 'Novena title must be at least 2 characters.')
    .max(160, 'Novena title must be 160 characters or fewer.'),
  subtitle: nullableTrimmedString(180, 'Subtitle'),
  whenPrayed: nullableTrimmedString(180, 'When prayed'),
  sortOrder: z
    .number()
    .int('Sort order must be a whole number.')
    .min(-9999, 'Sort order must be -9999 or greater.')
    .max(9999, 'Sort order must be 9999 or less.')
    .optional()
    .default(0),
};

export const StandaloneNovenaDraftSchema = z.object({
  ...StandaloneNovenaSharedFields,
  status: z.literal('draft'),
  opening: z
    .array(z.string())
    .optional()
    .default([])
    .transform((items) => items.map((item) => item.trim()).filter(Boolean)),
  closing: z
    .array(z.string())
    .optional()
    .default([DEFAULT_NOVENA_CLOSING])
    .transform((items) => items.map((item) => item.trim()).filter(Boolean)),
  invocation: z
    .string()
    .trim()
    .max(200, 'Novena invocation must be 200 characters or fewer.')
    .optional()
    .default(''),
  days: z
    .array(DraftNovenaDayEntrySchema)
    .max(9, 'A novena cannot have more than 9 days.')
    .optional()
    .default([]),
});

export const StandaloneNovenaPublishSchema = z.object({
  ...StandaloneNovenaSharedFields,
  status: z.literal('published'),
  opening: z
    .array(z.string().trim().min(1, 'Opening prayer lines cannot be blank.'))
    .min(1, 'Add at least one opening prayer paragraph before publishing.'),
  closing: z
    .array(z.string().trim().min(1, 'Closing prayer lines cannot be blank.'))
    .min(1, 'Add at least one closing prayer paragraph before publishing.')
    .default([DEFAULT_NOVENA_CLOSING]),
  invocation: z
    .string()
    .trim()
    .min(1, 'Novena invocation is required before publishing.')
    .max(200, 'Novena invocation must be 200 characters or fewer.'),
  days: z
    .array(NovenaDayEntrySchema)
    .length(9, 'A published novena must have all 9 days completed.'),
});

export const SaveStandaloneNovenaInputSchema = z.discriminatedUnion('status', [
  StandaloneNovenaDraftSchema,
  StandaloneNovenaPublishSchema,
]);

export const StandaloneNovenaIdInputSchema = z.object({
  id: z.string().uuid('Invalid novena ID.'),
});

export type DraftNovenaDayEntry = z.infer<typeof DraftNovenaDayEntrySchema>;
export type StandaloneNovenaDraftInput = z.infer<typeof StandaloneNovenaDraftSchema>;
export type StandaloneNovenaPublishInput = Omit<
  z.infer<typeof StandaloneNovenaPublishSchema>,
  'days'
> & {
  days: NovenaDayEntry[];
};
export type SaveStandaloneNovenaInput = z.infer<typeof SaveStandaloneNovenaInputSchema>;
export type SaveStandaloneNovenaRawInput = z.input<typeof SaveStandaloneNovenaInputSchema>;
