'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth/guards';
import { CATALOG_TAGS, saintDetailTag } from '@/lib/saints/catalog-cache';
import { getPortraitStoragePaths } from '@/lib/saints/format';
import {
  formatZodActionError,
  resolveUniqueSlug,
  SaveSaintInputSchema,
} from '@/lib/saints/schemas';
import type { Json } from '@/lib/supabase/database.types';

export type AdminSaintActionResult<T = Record<string, never>> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

const SaintIdPayloadSchema = z.object({
  id: z.string().uuid('Invalid saint ID.'),
});

const SavedSaintRpcResultSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
});

function revalidateSaintRoutes(slug: string, saintId?: string) {
  revalidateTag(CATALOG_TAGS.saints);
  revalidateTag(saintDetailTag(slug));
  revalidatePath('/');
  revalidatePath('/saints');
  revalidatePath('/prayers');
  revalidatePath('/favourites');
  revalidatePath(`/saints/${slug}`);
  revalidatePath(`/saints/${slug}/prayers`);
  revalidatePath(`/saints/${slug}/novena`);
  revalidatePath(`/api/og/saint/${slug}`);
  revalidatePath('/admin');
  revalidatePath('/admin/saints');
  if (saintId) {
    revalidatePath(`/admin/saints/${saintId}`);
  }
}

async function removePortraitIfUnreferenced(
  supabase: Awaited<ReturnType<typeof requireAdmin>>['supabase'],
  portraitPath: string | null | undefined,
): Promise<void> {
  const cleanPath = portraitPath?.trim();
  if (!cleanPath) return;

  const { data: remainingRef, error: refError } = await supabase
    .from('saints')
    .select('id')
    .eq('portrait_path', cleanPath)
    .limit(1)
    .maybeSingle();

  if (refError) {
    console.error('removePortraitIfUnreferenced check failed', refError.code);
    return;
  }

  if (!remainingRef) {
    const pathsToRemove = getPortraitStoragePaths(cleanPath);
    if (pathsToRemove.length === 0) return;

    const { error: removeError } = await supabase.storage
      .from('saint-portraits')
      .remove(pathsToRemove);
    if (removeError) {
      console.error('removePortraitIfUnreferenced storage remove failed', removeError.message);
    }
  }
}

export async function saveSaintAction(
  rawInput: unknown,
): Promise<
  AdminSaintActionResult<{
    id: string;
    slug: string;
    status: 'draft' | 'published';
  }>
> {
  const { supabase } = await requireAdmin();
  const parsed = SaveSaintInputSchema.safeParse(rawInput);

  if (!parsed.success) {
    return { ok: false, error: formatZodActionError(parsed.error) };
  }

  const data = parsed.data;
  let existing: {
    id: string;
    slug: string;
    published_at: string | null;
    portrait_path: string | null;
  } | null = null;

  if (data.id) {
    const { data: row, error: lookupError } = await supabase
      .from('saints')
      .select('id, slug, published_at, portrait_path')
      .eq('id', data.id)
      .maybeSingle();

    if (lookupError) {
      console.error('saveSaintAction lookup failed', lookupError.code);
      return { ok: false, error: 'Could not load saint record. Please try again.' };
    }

    if (!row) {
      return { ok: false, error: 'Saint not found.' };
    }

    existing = row;
  }

  let effectiveSlug: string;
  if (existing?.published_at !== null && existing?.published_at !== undefined) {
    effectiveSlug = existing.slug;
  } else {
    const { data: slugRows, error: slugsError } = await supabase
      .from('saints')
      .select('id, slug');

    if (slugsError) {
      console.error('saveSaintAction slug query failed', slugsError.code);
      return { ok: false, error: 'Could not verify saint URL slug. Please try again.' };
    }

    const otherSlugs = (slugRows ?? [])
      .filter((row) => row.id !== existing?.id)
      .map((row) => row.slug);

    effectiveSlug = resolveUniqueSlug(data.slug, otherSlugs);
  }

  const saintPayload: Record<string, Json | undefined> = {
    ...(existing ? { id: existing.id } : {}),
    slug: effectiveSlug,
    status: data.status,
    name: data.name,
    subtitle: data.subtitle,
    feastMonth: data.feastMonth,
    feastDay: data.feastDay,
    rank: data.rank,
    lived: data.lived,
    patronOf: data.patronOf,
    honours: data.honours,
    teaser: data.teaser,
    background: data.background,
    life: data.life,
    messageQuote: data.messageQuote,
    messageSource: data.messageSource,
    messageText: data.messageText,
    portraitPath: data.portraitPath,
    portraitAlt: data.portraitAlt,
    portraitCredit: data.portraitCredit,
    portraitPosX: data.portraitPosX,
    portraitPosY: data.portraitPosY,
    tintPrimary: data.tintPrimary,
    tintSecondary: data.tintSecondary,
    sourceUrl: data.sourceUrl,
  };

  const prayersPayload: Json = data.prayers.map((prayer) => ({
    slug: prayer.slug,
    title: prayer.title,
    kind: prayer.kind,
    note: prayer.note,
    text: prayer.text,
  }));

  const novenaPayload: Json | null = data.novena
    ? {
        title: data.novena.title,
        whenPrayed: data.novena.whenPrayed,
        opening: data.novena.opening,
        closing: data.novena.closing,
        invocation: data.novena.invocation,
        days: data.novena.days,
      }
    : null;

  const { data: rpcRaw, error: rpcError } = await supabase.rpc('admin_save_saint', {
    p_saint: saintPayload as Json,
    p_prayers: prayersPayload,
    p_novena: novenaPayload,
  });

  if (rpcError) {
    console.error('saveSaintAction admin_save_saint failed', rpcError.code);
    if (rpcError.code === '23505') {
      return { ok: false, error: 'That saint URL slug or prayer slug is already in use.' };
    }
    return {
      ok: false,
      error: 'Could not save saint. Please check all fields and try again.',
    };
  }

  const normalizedRpc = Array.isArray(rpcRaw) ? rpcRaw[0] : rpcRaw;
  const savedParsed = SavedSaintRpcResultSchema.safeParse(normalizedRpc);
  if (!savedParsed.success) {
    console.error('saveSaintAction returned unexpected RPC payload');
    return { ok: false, error: 'Could not confirm saved saint. Please refresh and verify.' };
  }

  const { id: savedId, slug: savedSlug } = savedParsed.data;

  if (data.portraitPath === null) {
    const { error: thumbFlagError } = await supabase
      .from('saints')
      .update({ portrait_has_thumb: false })
      .eq('id', savedId);
    if (thumbFlagError) {
      console.error('saveSaintAction portrait_has_thumb reset failed', thumbFlagError.code);
    }
  } else if (existing?.portrait_path !== data.portraitPath) {
    const { error: thumbFlagError } = await supabase
      .from('saints')
      .update({ portrait_has_thumb: true })
      .eq('id', savedId);
    if (thumbFlagError) {
      console.error('saveSaintAction portrait_has_thumb update failed', thumbFlagError.code);
    }
  }

  if (existing?.portrait_path && existing.portrait_path !== data.portraitPath) {
    await removePortraitIfUnreferenced(supabase, existing.portrait_path);
  }

  revalidateSaintRoutes(savedSlug, savedId);
  if (existing?.slug && existing.slug !== savedSlug) {
    revalidateSaintRoutes(existing.slug, savedId);
  }

  return {
    ok: true,
    id: savedId,
    slug: savedSlug,
    status: data.status,
  };
}

export async function unpublishSaintAction(
  rawInput: unknown,
): Promise<
  AdminSaintActionResult<{
    id: string;
    slug: string;
    status: 'draft';
  }>
> {
  const { supabase, user } = await requireAdmin();
  const parsed = SaintIdPayloadSchema.safeParse(rawInput);

  if (!parsed.success) {
    return { ok: false, error: 'Invalid saint ID.' };
  }

  const { id } = parsed.data;
  const { data: existing, error: lookupError } = await supabase
    .from('saints')
    .select('id, slug, published_at')
    .eq('id', id)
    .maybeSingle();

  if (lookupError) {
    console.error('unpublishSaintAction lookup failed', lookupError.code);
    return { ok: false, error: 'Could not load saint record. Please try again.' };
  }

  if (!existing) {
    return { ok: false, error: 'Saint not found.' };
  }

  const { error: updateError } = await supabase
    .from('saints')
    .update({
      status: 'draft',
      updated_by: user.id,
    })
    .eq('id', id);

  if (updateError) {
    console.error('unpublishSaintAction update failed', updateError.code);
    return { ok: false, error: 'Could not unpublish saint. Please try again.' };
  }

  revalidateSaintRoutes(existing.slug, existing.id);

  return {
    ok: true,
    id: existing.id,
    slug: existing.slug,
    status: 'draft',
  };
}

export async function deleteSaintAction(
  rawInput: unknown,
): Promise<
  AdminSaintActionResult<{
    id: string;
    slug: string;
  }>
> {
  const { supabase } = await requireAdmin();
  const parsed = SaintIdPayloadSchema.safeParse(rawInput);

  if (!parsed.success) {
    return { ok: false, error: 'Invalid saint ID.' };
  }

  const { id } = parsed.data;
  const { data: existing, error: lookupError } = await supabase
    .from('saints')
    .select('id, slug, portrait_path')
    .eq('id', id)
    .maybeSingle();

  if (lookupError) {
    console.error('deleteSaintAction lookup failed', lookupError.code);
    return { ok: false, error: 'Could not load saint record. Please try again.' };
  }

  if (!existing) {
    return { ok: false, error: 'Saint not found.' };
  }

  const { error: deleteError } = await supabase
    .from('saints')
    .delete()
    .eq('id', id);

  if (deleteError) {
    console.error('deleteSaintAction delete failed', deleteError.code);
    return { ok: false, error: 'Could not delete saint. Please try again.' };
  }

  await removePortraitIfUnreferenced(supabase, existing.portrait_path);
  revalidateSaintRoutes(existing.slug, existing.id);

  return {
    ok: true,
    id: existing.id,
    slug: existing.slug,
  };
}
