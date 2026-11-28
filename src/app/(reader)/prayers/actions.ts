'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireUser } from '@/lib/auth/guards';

const UpdateReaderStepSchema = z.object({
  readerStep: z.number().int().min(0).max(3),
});

export type PrayerActionResult<T = Record<string, never>> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

export async function updateReaderStepAction(
  rawInput: unknown,
): Promise<PrayerActionResult<{ readerStep: number }>> {
  const { supabase, user } = await requireUser('/prayers');
  const parsed = UpdateReaderStepSchema.safeParse(rawInput);

  if (!parsed.success) {
    return { ok: false, error: 'Invalid text size preference.' };
  }

  const { readerStep } = parsed.data;
  const { error } = await supabase
    .from('profiles')
    .update({ reader_step: readerStep })
    .eq('id', user.id);

  if (error) {
    console.error('updateReaderStepAction failed', error.code);
    return { ok: false, error: 'Could not save text size preference. Please try again.' };
  }

  revalidatePath('/prayers');
  revalidatePath('/account');
  return { ok: true, readerStep };
}
