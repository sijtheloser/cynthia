'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireUser } from '@/lib/auth/guards';

const ToggleFavouriteSchema = z.object({
  saintId: z.string().uuid(),
  saintSlug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
});

export type ActionResult<T = Record<string, never>> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

export async function toggleSaintFavouriteAction(
  rawInput: unknown,
): Promise<ActionResult<{ saved: boolean }>> {
  const { supabase, user } = await requireUser();
  const parsed = ToggleFavouriteSchema.safeParse(rawInput);

  if (!parsed.success) {
    return { ok: false, error: 'Invalid request.' };
  }

  const { saintId, saintSlug } = parsed.data;
  const { data: existing, error: lookupError } = await supabase
    .from('user_favourites')
    .select('saint_id')
    .eq('user_id', user.id)
    .eq('saint_id', saintId)
    .maybeSingle();

  if (lookupError) {
    console.error('toggleSaintFavouriteAction lookup failed', lookupError.code);
    return { ok: false, error: 'Could not update favourites. Please try again.' };
  }

  const mutation = existing
    ? await supabase.from('user_favourites').delete().eq('user_id', user.id).eq('saint_id', saintId)
    : await supabase.from('user_favourites').insert({ user_id: user.id, saint_id: saintId });

  if (mutation.error) {
    console.error('toggleSaintFavouriteAction write failed', mutation.error.code);
    return { ok: false, error: 'Could not update favourites. Please try again.' };
  }

  revalidatePath('/');
  revalidatePath('/saints');
  revalidatePath('/favourites');
  revalidatePath(`/saints/${saintSlug}`);
  revalidatePath(`/saints/${saintSlug}/prayers`);
  return { ok: true, saved: !existing };
}
