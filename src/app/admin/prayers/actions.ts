'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { requireAdmin } from '@/lib/auth/guards';
import { CATALOG_TAGS, dailyPrayerDetailTag } from '@/lib/saints/catalog-cache';
import {
  DailyPrayerIdInputSchema,
  DRAFT_PRAYER_PLACEHOLDER,
  ReorderDailyPrayerInputSchema,
  resolveUniquePrayerSlug,
  SaveDailyPrayerInputSchema,
} from '@/lib/saints/prayer-schemas';

export type PrayerAdminActionResult<T = undefined> =
  | (T extends undefined ? { ok: true } : { ok: true } & T)
  | { ok: false; error: string };

export async function saveDailyPrayerAction(
  rawInput: unknown,
): Promise<
  PrayerAdminActionResult<{
    id: string;
    slug: string;
    status: 'draft' | 'published';
  }>
> {
  const { supabase, user } = await requireAdmin();
  const parsed = SaveDailyPrayerInputSchema.safeParse(rawInput);

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Please review the prayer fields and try again.',
    };
  }

  const input = parsed.data;
  let existing: {
    id: string;
    slug: string;
    status: 'draft' | 'published';
    published_at: string | null;
  } | null = null;

  if (input.id) {
    const { data, error } = await supabase
      .from('daily_prayers')
      .select('id, slug, status, published_at')
      .eq('id', input.id)
      .maybeSingle();

    if (error) {
      console.error('saveDailyPrayerAction lookup failed', error.code);
      return { ok: false, error: 'Could not load existing prayer. Please try again.' };
    }
    if (!data) {
      return { ok: false, error: 'Prayer not found.' };
    }

    existing = data;
  }

  const isSlugLocked = existing?.published_at !== null && existing?.published_at !== undefined;
  let effectiveSlug: string;

  if (isSlugLocked && existing) {
    effectiveSlug = existing.slug;
  } else {
    let slugsQuery = supabase.from('daily_prayers').select('id, slug');
    if (existing) {
      slugsQuery = slugsQuery.neq('id', existing.id);
    }

    const { data: otherRows, error: slugsError } = await slugsQuery;
    if (slugsError) {
      console.error('saveDailyPrayerAction slug check failed', slugsError.code);
      return { ok: false, error: 'Could not verify prayer slug uniqueness. Please try again.' };
    }

    const otherSlugs = (otherRows ?? [])
      .filter((row) => row.id !== existing?.id)
      .map((row) => row.slug);
    effectiveSlug = resolveUniquePrayerSlug(input.slug, otherSlugs);
  }

  const publishedAt =
    input.status === 'published'
      ? (existing?.published_at ?? new Date().toISOString())
      : (existing?.published_at ?? null);

  const persistedText = input.text.length > 0 ? input.text : [DRAFT_PRAYER_PLACEHOLDER];

  let saved: { id: string; slug: string } | null = null;

  if (existing) {
    const { data, error } = await supabase
      .from('daily_prayers')
      .update({
        slug: effectiveSlug,
        title: input.title,
        category: input.category,
        kind: input.kind,
        note: input.note,
        text: persistedText,
        sort_order: input.sortOrder,
        status: input.status,
        published_at: publishedAt,
        updated_by: user.id,
      })
      .eq('id', existing.id)
      .select('id, slug')
      .single();

    if (error || !data) {
      console.error('saveDailyPrayerAction update failed', error?.code);
      return { ok: false, error: 'Could not save prayer changes. Please try again.' };
    }
    saved = data;
  } else {
    const { data, error } = await supabase
      .from('daily_prayers')
      .insert({
        slug: effectiveSlug,
        title: input.title,
        category: input.category,
        kind: input.kind,
        note: input.note,
        text: persistedText,
        sort_order: input.sortOrder,
        status: input.status,
        published_at: publishedAt,
        created_by: user.id,
        updated_by: user.id,
      })
      .select('id, slug')
      .single();

    if (error || !data) {
      console.error('saveDailyPrayerAction insert failed', error?.code);
      return { ok: false, error: 'Could not create daily prayer. Please try again.' };
    }
    saved = data;
  }

  revalidateTag(CATALOG_TAGS.prayers);
  revalidateTag(dailyPrayerDetailTag(saved.slug));
  if (existing && existing.slug !== saved.slug) {
    revalidateTag(dailyPrayerDetailTag(existing.slug));
  }
  revalidatePath('/');
  revalidatePath('/prayers');
  revalidatePath(`/prayers/${saved.slug}`);
  if (existing && existing.slug !== saved.slug) {
    revalidatePath(`/prayers/${existing.slug}`);
  }
  revalidatePath('/admin');
  revalidatePath('/admin/prayers');
  revalidatePath(`/admin/prayers/${saved.id}`);

  return {
    ok: true,
    id: saved.id,
    slug: saved.slug,
    status: input.status,
  };
}

export async function unpublishDailyPrayerAction(
  rawInput: unknown,
): Promise<PrayerAdminActionResult<{ id: string; slug: string }>> {
  const { supabase, user } = await requireAdmin();
  const parsed = DailyPrayerIdInputSchema.safeParse(rawInput);

  if (!parsed.success) {
    return { ok: false, error: 'Invalid prayer ID.' };
  }

  const { id } = parsed.data;
  const { data: existing, error: lookupError } = await supabase
    .from('daily_prayers')
    .select('id, slug, published_at')
    .eq('id', id)
    .maybeSingle();

  if (lookupError) {
    console.error('unpublishDailyPrayerAction lookup failed', lookupError.code);
    return { ok: false, error: 'Could not load prayer. Please try again.' };
  }
  if (!existing) {
    return { ok: false, error: 'Prayer not found.' };
  }

  const { error: updateError } = await supabase
    .from('daily_prayers')
    .update({
      status: 'draft',
      updated_by: user.id,
    })
    .eq('id', id);

  if (updateError) {
    console.error('unpublishDailyPrayerAction update failed', updateError.code);
    return { ok: false, error: 'Could not unpublish prayer. Please try again.' };
  }

  revalidateTag(CATALOG_TAGS.prayers);
  revalidateTag(dailyPrayerDetailTag(existing.slug));
  revalidatePath('/');
  revalidatePath('/prayers');
  revalidatePath(`/prayers/${existing.slug}`);
  revalidatePath('/admin');
  revalidatePath('/admin/prayers');
  revalidatePath(`/admin/prayers/${id}`);

  return { ok: true, id, slug: existing.slug };
}

export async function reorderDailyPrayerAction(
  rawInput: unknown,
): Promise<PrayerAdminActionResult> {
  const { supabase, user } = await requireAdmin();
  const parsed = ReorderDailyPrayerInputSchema.safeParse(rawInput);

  if (!parsed.success) {
    return { ok: false, error: 'Invalid reorder request.' };
  }

  const { id, direction } = parsed.data;
  const { data: target, error: targetError } = await supabase
    .from('daily_prayers')
    .select('id, category, sort_order')
    .eq('id', id)
    .maybeSingle();

  if (targetError) {
    console.error('reorderDailyPrayerAction target lookup failed', targetError.code);
    return { ok: false, error: 'Could not load prayer order. Please try again.' };
  }
  if (!target) {
    return { ok: false, error: 'Prayer not found.' };
  }

  const { data: categoryPrayers, error: listError } = await supabase
    .from('daily_prayers')
    .select('id, sort_order, title')
    .eq('category', target.category)
    .order('sort_order', { ascending: true })
    .order('title', { ascending: true })
    .order('id', { ascending: true });

  if (listError) {
    console.error('reorderDailyPrayerAction category query failed', listError.code);
    return { ok: false, error: 'Could not load category prayers. Please try again.' };
  }

  const rows = categoryPrayers ?? [];
  const currentIndex = rows.findIndex((row) => row.id === id);
  if (currentIndex === -1) {
    return { ok: false, error: 'Prayer not found.' };
  }

  const adjacentIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
  if (adjacentIndex < 0 || adjacentIndex >= rows.length) {
    return { ok: true };
  }

  const reordered = [...rows];
  const currentItem = reordered[currentIndex];
  reordered[currentIndex] = reordered[adjacentIndex];
  reordered[adjacentIndex] = currentItem;

  for (let index = 0; index < reordered.length; index += 1) {
    const row = reordered[index];
    const nextSortOrder = index * 10;
    if (row.sort_order === nextSortOrder) {
      continue;
    }

    const { error: updateError } = await supabase
      .from('daily_prayers')
      .update({
        sort_order: nextSortOrder,
        updated_by: user.id,
      })
      .eq('id', row.id);

    if (updateError) {
      console.error('reorderDailyPrayerAction update failed', updateError.code);
      return { ok: false, error: 'Could not reorder prayers. Please try again.' };
    }
  }

  revalidateTag(CATALOG_TAGS.prayers);
  revalidatePath('/');
  revalidatePath('/prayers');
  revalidatePath('/admin/prayers');

  return { ok: true };
}

export async function deleteDailyPrayerAction(
  rawInput: unknown,
): Promise<PrayerAdminActionResult<{ id: string }>> {
  const { supabase } = await requireAdmin();
  const parsed = DailyPrayerIdInputSchema.safeParse(rawInput);

  if (!parsed.success) {
    return { ok: false, error: 'Invalid prayer ID.' };
  }

  const { id } = parsed.data;
  const { data: existing, error: lookupError } = await supabase
    .from('daily_prayers')
    .select('id, slug')
    .eq('id', id)
    .maybeSingle();

  if (lookupError) {
    console.error('deleteDailyPrayerAction lookup failed', lookupError.code);
    return { ok: false, error: 'Could not load prayer. Please try again.' };
  }
  if (!existing) {
    return { ok: false, error: 'Prayer not found.' };
  }

  const { error: deleteError } = await supabase.from('daily_prayers').delete().eq('id', id);

  if (deleteError) {
    console.error('deleteDailyPrayerAction delete failed', deleteError.code);
    return { ok: false, error: 'Could not delete prayer. Please try again.' };
  }

  revalidateTag(CATALOG_TAGS.prayers);
  revalidateTag(dailyPrayerDetailTag(existing.slug));
  revalidatePath('/');
  revalidatePath('/prayers');
  revalidatePath(`/prayers/${existing.slug}`);
  revalidatePath('/admin');
  revalidatePath('/admin/prayers');

  return { ok: true, id };
}
