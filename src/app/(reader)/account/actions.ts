'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireUser } from '@/lib/auth/guards';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

const UpdatePreferencesSchema = z.object({
  readerStep: z.number().int().min(0).max(3),
  themePref: z.enum(['system', 'light', 'dark']),
});

const DeleteAccountSchema = z.object({
  confirm: z.literal('DELETE'),
});

export type AccountActionResult<T = undefined> =
  | (T extends undefined ? { ok: true } : { ok: true } & T)
  | { ok: false; error: string };

export async function updatePreferencesAction(
  rawInput: unknown,
): Promise<AccountActionResult<{ readerStep: number; themePref: 'system' | 'light' | 'dark' }>> {
  const { supabase, user } = await requireUser('/account');
  const parsed = UpdatePreferencesSchema.safeParse(rawInput);

  if (!parsed.success) {
    return { ok: false, error: 'Invalid preference selection.' };
  }

  const { readerStep, themePref } = parsed.data;
  const { error } = await supabase
    .from('profiles')
    .update({ reader_step: readerStep, theme_pref: themePref })
    .eq('id', user.id);

  if (error) {
    console.error('updatePreferencesAction failed', error.code);
    return { ok: false, error: 'Could not save preferences. Please try again.' };
  }

  revalidatePath('/account');
  revalidatePath('/');
  revalidatePath('/saints');
  revalidatePath('/prayers');
  return { ok: true, readerStep, themePref };
}

export async function deleteMyAccountAction(
  rawInput: unknown,
): Promise<AccountActionResult> {
  const { supabase, user } = await requireUser('/account');
  const parsed = DeleteAccountSchema.safeParse(rawInput);

  if (!parsed.success) {
    return { ok: false, error: 'Please type DELETE to confirm account deletion.' };
  }

  const admin = createAdminSupabaseClient();
  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);

  if (deleteError) {
    console.error('deleteMyAccountAction failed', deleteError.message);
    return { ok: false, error: 'Could not delete account right now. Please try again.' };
  }

  await supabase.auth.signOut().catch(() => null);
  revalidatePath('/');
  return { ok: true };
}
