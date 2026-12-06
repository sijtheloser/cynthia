'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireUser } from '@/lib/auth/guards';

const SaintTargetSchema = z.object({
  saintId: z.string().uuid(),
  saintSlug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
});

const ToggleFavouriteSchema = SaintTargetSchema.extend({
  desiredSaved: z.boolean().optional(),
});

const ToggleNovenaDaySchema = SaintTargetSchema.extend({
  dayIndex: z.number().int().min(0).max(8),
  completed: z.boolean(),
});

const SaveNovenaIntentionSchema = SaintTargetSchema.extend({
  intention: z.string().max(500),
});

const StandaloneNovenaTargetSchema = z.object({
  novenaId: z.string().uuid(),
  novenaSlug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
});

const ToggleStandaloneNovenaDaySchema = StandaloneNovenaTargetSchema.extend({
  dayIndex: z.number().int().min(0).max(8),
  completed: z.boolean(),
});

const SaveStandaloneNovenaIntentionSchema = StandaloneNovenaTargetSchema.extend({
  intention: z.string().max(500),
});

const UpdateNovenaReaderStepSchema = z.object({
  readerStep: z.number().int().min(0).max(3),
});

export type ActionResult<T = undefined> =
  | (T extends undefined ? { ok: true } : { ok: true } & T)
  | { ok: false; error: string };

function normalizeCompletedDays(raw: readonly boolean[] | null | undefined): boolean[] {
  return Array.from({ length: 9 }, (_, index) => Boolean(raw?.[index]));
}

function revalidateNovenaPaths(saintSlug: string): void {
  revalidatePath('/');
  revalidatePath('/prayers');
  revalidatePath(`/saints/${saintSlug}`);
  revalidatePath(`/saints/${saintSlug}/prayers`);
  revalidatePath(`/saints/${saintSlug}/novena`);
}

function revalidateStandaloneNovenaPaths(novenaSlug: string): void {
  revalidatePath('/');
  revalidatePath('/prayers');
  revalidatePath(`/prayers/novenas/${novenaSlug}`);
}

export async function toggleFavouriteAction(
  rawInput: unknown,
): Promise<ActionResult<{ saved: boolean }>> {
  const { supabase, user } = await requireUser();
  const parsed = ToggleFavouriteSchema.safeParse(rawInput);

  if (!parsed.success) {
    return { ok: false, error: 'Invalid request.' };
  }

  const { saintId, saintSlug, desiredSaved } = parsed.data;
  const { data: existing, error: lookupError } = await supabase
    .from('user_favourites')
    .select('saint_id')
    .eq('user_id', user.id)
    .eq('saint_id', saintId)
    .maybeSingle();

  if (lookupError) {
    console.error('toggleFavouriteAction lookup failed', lookupError.code);
    return { ok: false, error: 'Could not update favourites. Please try again.' };
  }

  const targetSaved = desiredSaved ?? !existing;
  let writeError: { code?: string } | null = null;

  if (targetSaved && !existing) {
    const { error } = await supabase
      .from('user_favourites')
      .insert({ user_id: user.id, saint_id: saintId });
    writeError = error;
  } else if (!targetSaved && existing) {
    const { error } = await supabase
      .from('user_favourites')
      .delete()
      .eq('user_id', user.id)
      .eq('saint_id', saintId);
    writeError = error;
  }

  if (writeError) {
    console.error('toggleFavouriteAction write failed', writeError.code);
    return { ok: false, error: 'Could not update favourites. Please try again.' };
  }

  revalidatePath('/');
  revalidatePath('/saints');
  revalidatePath('/favourites');
  revalidatePath('/prayers');
  revalidatePath(`/saints/${saintSlug}`);
  revalidatePath(`/saints/${saintSlug}/prayers`);
  return { ok: true, saved: targetSaved };
}

export async function toggleNovenaDayAction(
  rawInput: unknown,
): Promise<ActionResult<{ completedDays: boolean[] }>> {
  const { supabase, user } = await requireUser();
  const parsed = ToggleNovenaDaySchema.safeParse(rawInput);

  if (!parsed.success) {
    return { ok: false, error: 'Invalid novena day update.' };
  }

  const { saintId, saintSlug, dayIndex, completed } = parsed.data;
  const { data: existing, error: lookupError } = await supabase
    .from('user_novena_progress')
    .select('completed_days, intention')
    .eq('user_id', user.id)
    .eq('saint_id', saintId)
    .maybeSingle();

  if (lookupError) {
    console.error('toggleNovenaDayAction lookup failed', lookupError.code);
    return { ok: false, error: 'Could not update novena progress. Please try again.' };
  }

  const nextDays = normalizeCompletedDays(existing?.completed_days);
  nextDays[dayIndex] = completed;
  const completedAt = nextDays.every(Boolean) ? new Date().toISOString() : null;

  const { error: upsertError } = await supabase.from('user_novena_progress').upsert(
    {
      user_id: user.id,
      saint_id: saintId,
      completed_days: nextDays,
      intention: existing?.intention ?? null,
      completed_at: completedAt,
    },
    { onConflict: 'user_id,saint_id' },
  );

  if (upsertError) {
    console.error('toggleNovenaDayAction write failed', upsertError.code);
    return { ok: false, error: 'Could not update novena progress. Please try again.' };
  }

  revalidateNovenaPaths(saintSlug);
  return { ok: true, completedDays: nextDays };
}

export async function saveNovenaIntentionAction(
  rawInput: unknown,
): Promise<ActionResult<{ intention: string | null }>> {
  const { supabase, user } = await requireUser();
  const parsed = SaveNovenaIntentionSchema.safeParse(rawInput);

  if (!parsed.success) {
    return { ok: false, error: 'Intention must be 500 characters or fewer.' };
  }

  const { saintId, saintSlug, intention } = parsed.data;
  const normalizedIntention = intention.trim() || null;

  const { data: existing, error: lookupError } = await supabase
    .from('user_novena_progress')
    .select('completed_days, completed_at')
    .eq('user_id', user.id)
    .eq('saint_id', saintId)
    .maybeSingle();

  if (lookupError) {
    console.error('saveNovenaIntentionAction lookup failed', lookupError.code);
    return { ok: false, error: 'Could not save your intention. Please try again.' };
  }

  const completedDays = normalizeCompletedDays(existing?.completed_days);
  const completedAt = existing?.completed_at ?? null;

  const { error: upsertError } = await supabase.from('user_novena_progress').upsert(
    {
      user_id: user.id,
      saint_id: saintId,
      completed_days: completedDays,
      intention: normalizedIntention,
      completed_at: completedAt,
    },
    { onConflict: 'user_id,saint_id' },
  );

  if (upsertError) {
    console.error('saveNovenaIntentionAction write failed', upsertError.code);
    return { ok: false, error: 'Could not save your intention. Please try again.' };
  }

  revalidatePath('/');
  revalidatePath('/prayers');
  revalidatePath(`/saints/${saintSlug}/novena`);
  return { ok: true, intention: normalizedIntention };
}

export async function resetNovenaDaysAction(
  rawInput: unknown,
): Promise<ActionResult<{ completedDays: boolean[]; intention: string | null }>> {
  const { supabase, user } = await requireUser();
  const parsed = SaintTargetSchema.safeParse(rawInput);

  if (!parsed.success) {
    return { ok: false, error: 'Invalid request.' };
  }

  const { saintId, saintSlug } = parsed.data;
  const { data: existing, error: lookupError } = await supabase
    .from('user_novena_progress')
    .select('intention')
    .eq('user_id', user.id)
    .eq('saint_id', saintId)
    .maybeSingle();

  if (lookupError) {
    console.error('resetNovenaDaysAction lookup failed', lookupError.code);
    return { ok: false, error: 'Could not reset novena days. Please try again.' };
  }

  const resetDays = normalizeCompletedDays(null);

  if (existing) {
    const { error: updateError } = await supabase
      .from('user_novena_progress')
      .update({
        completed_days: resetDays,
        completed_at: null,
      })
      .eq('user_id', user.id)
      .eq('saint_id', saintId);

    if (updateError) {
      console.error('resetNovenaDaysAction update failed', updateError.code);
      return { ok: false, error: 'Could not reset novena days. Please try again.' };
    }
  }

  revalidateNovenaPaths(saintSlug);
  return {
    ok: true,
    completedDays: resetDays,
    intention: existing?.intention ?? null,
  };
}

export async function removeNovenaAction(rawInput: unknown): Promise<ActionResult> {
  const { supabase, user } = await requireUser();
  const parsed = SaintTargetSchema.safeParse(rawInput);

  if (!parsed.success) {
    return { ok: false, error: 'Invalid request.' };
  }

  const { saintId, saintSlug } = parsed.data;
  const { error: deleteError } = await supabase
    .from('user_novena_progress')
    .delete()
    .eq('user_id', user.id)
    .eq('saint_id', saintId);

  if (deleteError) {
    console.error('removeNovenaAction delete failed', deleteError.code);
    return { ok: false, error: 'Could not remove novena. Please try again.' };
  }

  revalidateNovenaPaths(saintSlug);
  return { ok: true };
}

export async function updateNovenaReaderStepAction(
  rawInput: unknown,
): Promise<ActionResult<{ readerStep: number }>> {
  const { supabase, user } = await requireUser();
  const parsed = UpdateNovenaReaderStepSchema.safeParse(rawInput);

  if (!parsed.success) {
    return { ok: false, error: 'Invalid text size setting.' };
  }

  const { readerStep } = parsed.data;
  const { error: updateError } = await supabase
    .from('profiles')
    .update({ reader_step: readerStep })
    .eq('id', user.id);

  if (updateError) {
    console.error('updateNovenaReaderStepAction failed', updateError.code);
    return { ok: false, error: 'Could not update text size. Please try again.' };
  }

  revalidatePath('/account');
  return { ok: true, readerStep };
}

export async function toggleStandaloneNovenaDayAction(
  rawInput: unknown,
): Promise<ActionResult<{ completedDays: boolean[] }>> {
  const { supabase, user } = await requireUser();
  const parsed = ToggleStandaloneNovenaDaySchema.safeParse(rawInput);

  if (!parsed.success) {
    return { ok: false, error: 'Invalid novena day update.' };
  }

  const { novenaId, novenaSlug, dayIndex, completed } = parsed.data;
  const { data: existing, error: lookupError } = await supabase
    .from('user_standalone_novena_progress')
    .select('completed_days, intention')
    .eq('user_id', user.id)
    .eq('novena_id', novenaId)
    .maybeSingle();

  if (lookupError) {
    console.error('toggleStandaloneNovenaDayAction lookup failed', lookupError.code);
    return { ok: false, error: 'Could not update novena progress. Please try again.' };
  }

  const nextDays = normalizeCompletedDays(existing?.completed_days);
  nextDays[dayIndex] = completed;
  const completedAt = nextDays.every(Boolean) ? new Date().toISOString() : null;

  const { error: upsertError } = await supabase.from('user_standalone_novena_progress').upsert(
    {
      user_id: user.id,
      novena_id: novenaId,
      completed_days: nextDays,
      intention: existing?.intention ?? null,
      completed_at: completedAt,
    },
    { onConflict: 'user_id,novena_id' },
  );

  if (upsertError) {
    console.error('toggleStandaloneNovenaDayAction write failed', upsertError.code);
    return { ok: false, error: 'Could not update novena progress. Please try again.' };
  }

  revalidateStandaloneNovenaPaths(novenaSlug);
  return { ok: true, completedDays: nextDays };
}

export async function saveStandaloneNovenaIntentionAction(
  rawInput: unknown,
): Promise<ActionResult<{ intention: string | null }>> {
  const { supabase, user } = await requireUser();
  const parsed = SaveStandaloneNovenaIntentionSchema.safeParse(rawInput);

  if (!parsed.success) {
    return { ok: false, error: 'Intention must be 500 characters or fewer.' };
  }

  const { novenaId, novenaSlug, intention } = parsed.data;
  const normalizedIntention = intention.trim() || null;

  const { data: existing, error: lookupError } = await supabase
    .from('user_standalone_novena_progress')
    .select('completed_days, completed_at')
    .eq('user_id', user.id)
    .eq('novena_id', novenaId)
    .maybeSingle();

  if (lookupError) {
    console.error('saveStandaloneNovenaIntentionAction lookup failed', lookupError.code);
    return { ok: false, error: 'Could not save your intention. Please try again.' };
  }

  const completedDays = normalizeCompletedDays(existing?.completed_days);
  const completedAt = existing?.completed_at ?? null;

  const { error: upsertError } = await supabase.from('user_standalone_novena_progress').upsert(
    {
      user_id: user.id,
      novena_id: novenaId,
      completed_days: completedDays,
      intention: normalizedIntention,
      completed_at: completedAt,
    },
    { onConflict: 'user_id,novena_id' },
  );

  if (upsertError) {
    console.error('saveStandaloneNovenaIntentionAction write failed', upsertError.code);
    return { ok: false, error: 'Could not save your intention. Please try again.' };
  }

  revalidateStandaloneNovenaPaths(novenaSlug);
  return { ok: true, intention: normalizedIntention };
}

export async function resetStandaloneNovenaDaysAction(
  rawInput: unknown,
): Promise<ActionResult<{ completedDays: boolean[]; intention: string | null }>> {
  const { supabase, user } = await requireUser();
  const parsed = StandaloneNovenaTargetSchema.safeParse(rawInput);

  if (!parsed.success) {
    return { ok: false, error: 'Invalid request.' };
  }

  const { novenaId, novenaSlug } = parsed.data;
  const { data: existing, error: lookupError } = await supabase
    .from('user_standalone_novena_progress')
    .select('intention')
    .eq('user_id', user.id)
    .eq('novena_id', novenaId)
    .maybeSingle();

  if (lookupError) {
    console.error('resetStandaloneNovenaDaysAction lookup failed', lookupError.code);
    return { ok: false, error: 'Could not reset novena days. Please try again.' };
  }

  const resetDays = normalizeCompletedDays(null);

  if (existing) {
    const { error: updateError } = await supabase
      .from('user_standalone_novena_progress')
      .update({
        completed_days: resetDays,
        completed_at: null,
      })
      .eq('user_id', user.id)
      .eq('novena_id', novenaId);

    if (updateError) {
      console.error('resetStandaloneNovenaDaysAction update failed', updateError.code);
      return { ok: false, error: 'Could not reset novena days. Please try again.' };
    }
  }

  revalidateStandaloneNovenaPaths(novenaSlug);
  return {
    ok: true,
    completedDays: resetDays,
    intention: existing?.intention ?? null,
  };
}

export async function removeStandaloneNovenaAction(rawInput: unknown): Promise<ActionResult> {
  const { supabase, user } = await requireUser();
  const parsed = StandaloneNovenaTargetSchema.safeParse(rawInput);

  if (!parsed.success) {
    return { ok: false, error: 'Invalid request.' };
  }

  const { novenaId, novenaSlug } = parsed.data;
  const { error: deleteError } = await supabase
    .from('user_standalone_novena_progress')
    .delete()
    .eq('user_id', user.id)
    .eq('novena_id', novenaId);

  if (deleteError) {
    console.error('removeStandaloneNovenaAction delete failed', deleteError.code);
    return { ok: false, error: 'Could not remove novena. Please try again.' };
  }

  revalidateStandaloneNovenaPaths(novenaSlug);
  return { ok: true };
}
