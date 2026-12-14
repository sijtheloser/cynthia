'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth/guards';
import { CATALOG_TAGS, standaloneNovenaDetailTag } from '@/lib/saints/catalog-cache';
import {
  cleanDraftNovenaDays,
  cleanDraftNovenaInvocation,
  cleanDraftNovenaOpening,
  DRAFT_NOVENA_DAY_TEXT_PLACEHOLDER,
  DRAFT_NOVENA_DAY_THEME_PLACEHOLDER,
  DRAFT_NOVENA_INVOCATION_PLACEHOLDER,
  DRAFT_NOVENA_OPENING_PLACEHOLDER,
} from '@/lib/saints/admin-queries';
import { DEFAULT_NOVENA_CLOSING, formatZodActionError } from '@/lib/saints/schemas';
import {
  resolveUniqueStandaloneNovenaSlug,
  SaveStandaloneNovenaInputSchema,
  StandaloneNovenaIdInputSchema,
  StandaloneNovenaPublishSchema,
} from '@/lib/saints/standalone-novena-schemas';
import type { NovenaDayEntry } from '@/lib/supabase/database.types';

export type StandaloneNovenaAdminActionResult<T = undefined> =
  | (T extends undefined ? { ok: true } : { ok: true } & T)
  | { ok: false; error: string };

const SetStandaloneNovenaStatusInputSchema = StandaloneNovenaIdInputSchema.extend({
  status: z.enum(['draft', 'published']),
});

function revalidateStandaloneNovenaRoutes(slug: string, id: string, previousSlug?: string | null) {
  revalidateTag(CATALOG_TAGS.novenas);
  revalidateTag(standaloneNovenaDetailTag(slug));
  if (previousSlug && previousSlug !== slug) {
    revalidateTag(standaloneNovenaDetailTag(previousSlug));
  }
  revalidatePath('/');
  revalidatePath('/prayers');
  revalidatePath(`/prayers/novenas/${slug}`);
  if (previousSlug && previousSlug !== slug) {
    revalidatePath(`/prayers/novenas/${previousSlug}`);
  }
  revalidatePath('/admin');
  revalidatePath('/admin/novenas');
  revalidatePath(`/admin/novenas/${id}`);
}

export async function saveStandaloneNovenaAction(
  rawInput: unknown,
): Promise<
  StandaloneNovenaAdminActionResult<{
    id: string;
    slug: string;
    status: 'draft' | 'published';
  }>
> {
  const { supabase, user } = await requireAdmin();
  const parsed = SaveStandaloneNovenaInputSchema.safeParse(rawInput);

  if (!parsed.success) {
    return {
      ok: false,
      error: formatZodActionError(parsed.error),
    };
  }

  const input = parsed.data;

  // Guard against publishing raw draft placeholders
  if (input.status === 'published') {
    const cleanedOpening = cleanDraftNovenaOpening(input.opening);
    const cleanedInvocation = cleanDraftNovenaInvocation(input.invocation);
    const cleanedDays = cleanDraftNovenaDays(input.days);
    const publishCheck = StandaloneNovenaPublishSchema.safeParse({
      ...input,
      opening: cleanedOpening,
      invocation: cleanedInvocation,
      days: cleanedDays,
    });
    if (!publishCheck.success) {
      return {
        ok: false,
        error: formatZodActionError(publishCheck.error),
      };
    }
  }

  let existing: {
    id: string;
    slug: string;
    status: 'draft' | 'published';
    published_at: string | null;
  } | null = null;

  if (input.id) {
    const { data, error } = await supabase
      .from('standalone_novenas')
      .select('id, slug, status, published_at')
      .eq('id', input.id)
      .maybeSingle();

    if (error) {
      console.error('saveStandaloneNovenaAction lookup failed', error.code);
      return { ok: false, error: 'Could not load existing novena. Please try again.' };
    }
    if (!data) {
      return { ok: false, error: 'Novena not found.' };
    }

    existing = data;
  }

  const isSlugLocked = existing?.published_at !== null && existing?.published_at !== undefined;
  let effectiveSlug: string;

  if (isSlugLocked && existing) {
    effectiveSlug = existing.slug;
  } else {
    let slugsQuery = supabase.from('standalone_novenas').select('id, slug');
    if (existing) {
      slugsQuery = slugsQuery.neq('id', existing.id);
    }

    const { data: otherRows, error: slugsError } = await slugsQuery;
    if (slugsError) {
      console.error('saveStandaloneNovenaAction slug check failed', slugsError.code);
      return { ok: false, error: 'Could not verify novena slug uniqueness. Please try again.' };
    }

    const otherSlugs = (otherRows ?? [])
      .filter((row) => row.id !== existing?.id)
      .map((row) => row.slug);
    effectiveSlug = resolveUniqueStandaloneNovenaSlug(input.slug, otherSlugs);
  }

  const publishedAt =
    input.status === 'published'
      ? (existing?.published_at ?? new Date().toISOString())
      : (existing?.published_at ?? null);

  const cleanedOpening = cleanDraftNovenaOpening(input.opening);
  const persistedOpening =
    cleanedOpening.length > 0 ? cleanedOpening : [DRAFT_NOVENA_OPENING_PLACEHOLDER];
  const persistedClosing =
    input.closing.length > 0 ? input.closing : [DEFAULT_NOVENA_CLOSING];
  const cleanedInvocation = cleanDraftNovenaInvocation(input.invocation);
  const persistedInvocation = cleanedInvocation || DRAFT_NOVENA_INVOCATION_PLACEHOLDER;
  const persistedDays: NovenaDayEntry[] = Array.from({ length: 9 }, (_, index) => {
    const day = input.days[index];
    const theme = day?.theme?.trim() ?? '';
    const text = day?.text?.trim() ?? '';
    return {
      theme: theme || DRAFT_NOVENA_DAY_THEME_PLACEHOLDER,
      text: text || DRAFT_NOVENA_DAY_TEXT_PLACEHOLDER,
    };
  });

  let saved: { id: string; slug: string } | null = null;

  if (existing) {
    const { data, error } = await supabase
      .from('standalone_novenas')
      .update({
        slug: effectiveSlug,
        title: input.title,
        subtitle: input.subtitle,
        when_prayed: input.whenPrayed,
        opening: persistedOpening,
        closing: persistedClosing,
        invocation: persistedInvocation,
        days: persistedDays,
        sort_order: input.sortOrder,
        status: input.status,
        published_at: publishedAt,
        updated_by: user.id,
      })
      .eq('id', existing.id)
      .select('id, slug')
      .single();

    if (error || !data) {
      console.error('saveStandaloneNovenaAction update failed', error?.code);
      return { ok: false, error: 'Could not save novena changes. Please try again.' };
    }
    saved = data;
  } else {
    const { data, error } = await supabase
      .from('standalone_novenas')
      .insert({
        slug: effectiveSlug,
        title: input.title,
        subtitle: input.subtitle,
        when_prayed: input.whenPrayed,
        opening: persistedOpening,
        closing: persistedClosing,
        invocation: persistedInvocation,
        days: persistedDays,
        sort_order: input.sortOrder,
        status: input.status,
        published_at: publishedAt,
        created_by: user.id,
        updated_by: user.id,
      })
      .select('id, slug')
      .single();

    if (error || !data) {
      console.error('saveStandaloneNovenaAction insert failed', error?.code);
      return { ok: false, error: 'Could not create standalone novena. Please try again.' };
    }
    saved = data;
  }

  revalidateStandaloneNovenaRoutes(saved.slug, saved.id, existing?.slug);

  return {
    ok: true,
    id: saved.id,
    slug: saved.slug,
    status: input.status,
  };
}

export async function setStandaloneNovenaStatusAction(
  rawInput: unknown,
): Promise<
  StandaloneNovenaAdminActionResult<{
    id: string;
    slug: string;
    status: 'draft' | 'published';
  }>
> {
  const { supabase, user } = await requireAdmin();
  const parsed = SetStandaloneNovenaStatusInputSchema.safeParse(rawInput);

  if (!parsed.success) {
    return {
      ok: false,
      error: formatZodActionError(parsed.error),
    };
  }

  const { id, status } = parsed.data;
  const { data: existing, error: lookupError } = await supabase
    .from('standalone_novenas')
    .select(
      'id, slug, title, subtitle, when_prayed, opening, closing, invocation, days, sort_order, status, published_at',
    )
    .eq('id', id)
    .maybeSingle();

  if (lookupError) {
    console.error('setStandaloneNovenaStatusAction lookup failed', lookupError.code);
    return { ok: false, error: 'Could not load novena. Please try again.' };
  }
  if (!existing) {
    return { ok: false, error: 'Novena not found.' };
  }

  if (status === 'published') {
    const cleanedDays = cleanDraftNovenaDays(Array.isArray(existing.days) ? existing.days : []);
    const publishValidation = StandaloneNovenaPublishSchema.safeParse({
      id: existing.id,
      slug: existing.slug,
      title: existing.title,
      subtitle: existing.subtitle,
      whenPrayed: existing.when_prayed,
      sortOrder: existing.sort_order,
      status: 'published',
      opening: cleanDraftNovenaOpening(existing.opening),
      closing: existing.closing,
      invocation: cleanDraftNovenaInvocation(existing.invocation),
      days: cleanedDays,
    });

    if (!publishValidation.success) {
      return {
        ok: false,
        error: formatZodActionError(publishValidation.error),
      };
    }
  }

  const publishedAt =
    status === 'published'
      ? (existing.published_at ?? new Date().toISOString())
      : existing.published_at;

  const { error: updateError } = await supabase
    .from('standalone_novenas')
    .update({
      status,
      published_at: publishedAt,
      updated_by: user.id,
    })
    .eq('id', id);

  if (updateError) {
    console.error('setStandaloneNovenaStatusAction update failed', updateError.code);
    return {
      ok: false,
      error:
        status === 'published'
          ? 'Could not publish novena. Please try again.'
          : 'Could not unpublish novena. Please try again.',
    };
  }

  revalidateStandaloneNovenaRoutes(existing.slug, id);

  return {
    ok: true,
    id,
    slug: existing.slug,
    status,
  };
}

export async function deleteStandaloneNovenaAction(
  rawInput: unknown,
): Promise<StandaloneNovenaAdminActionResult<{ id: string }>> {
  const { supabase } = await requireAdmin();
  const parsed = StandaloneNovenaIdInputSchema.safeParse(rawInput);

  if (!parsed.success) {
    return { ok: false, error: 'Invalid novena ID.' };
  }

  const { id } = parsed.data;
  const { data: existing, error: lookupError } = await supabase
    .from('standalone_novenas')
    .select('id, slug')
    .eq('id', id)
    .maybeSingle();

  if (lookupError) {
    console.error('deleteStandaloneNovenaAction lookup failed', lookupError.code);
    return { ok: false, error: 'Could not load novena. Please try again.' };
  }
  if (!existing) {
    return { ok: false, error: 'Novena not found.' };
  }

  const { error: deleteError } = await supabase
    .from('standalone_novenas')
    .delete()
    .eq('id', id);

  if (deleteError) {
    console.error('deleteStandaloneNovenaAction delete failed', deleteError.code);
    return { ok: false, error: 'Could not delete novena. Please try again.' };
  }

  revalidateStandaloneNovenaRoutes(existing.slug, id);

  return { ok: true, id };
}
