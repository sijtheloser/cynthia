'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireUser } from '@/lib/auth/guards';
import {
  formatFullName,
  PASSWORD_MAX_LENGTH,
  PasswordWithConfirmSchema,
  ProfileNamesSchema,
} from '@/lib/auth/password-schemas';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

const UpdatePreferencesSchema = z.object({
  readerStep: z.number().int().min(0).max(3),
  themePref: z.enum(['system', 'light', 'dark']),
});

const ChangePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, 'Please enter your current password.')
      .max(PASSWORD_MAX_LENGTH, 'Current password is too long.'),
    captchaToken: z.string().optional(),
  })
  .and(PasswordWithConfirmSchema);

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

export async function updateProfileNamesAction(
  rawInput: unknown,
): Promise<AccountActionResult<{ firstName: string; lastName: string; displayName: string }>> {
  const { supabase, user } = await requireUser('/account');
  const parsed = ProfileNamesSchema.safeParse(rawInput);

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Please enter both your first and last name.',
    };
  }

  const { firstName, lastName } = parsed.data;
  const displayName = formatFullName(firstName, lastName);

  const { error } = await supabase
    .from('profiles')
    .update({
      first_name: firstName,
      last_name: lastName,
      display_name: displayName,
    })
    .eq('id', user.id);

  if (error) {
    console.error('updateProfileNamesAction failed', error.code);
    return { ok: false, error: 'Could not save your name. Please try again.' };
  }

  try {
    const { error: metaError } = await supabase.auth.updateUser({
      data: {
        first_name: firstName,
        last_name: lastName,
        full_name: displayName,
      },
    });
    if (metaError) {
      console.error(
        'updateProfileNamesAction auth metadata sync failed',
        metaError.code ?? metaError.status ?? 'unknown',
      );
    }
  } catch {
    // Non-fatal: public.profiles already holds the authoritative updated name.
  }

  revalidatePath('/account');
  revalidatePath('/');
  revalidatePath('/saints');
  revalidatePath('/prayers');
  revalidatePath('/favourites');

  return { ok: true, firstName, lastName, displayName };
}

export async function changePasswordAction(rawInput: unknown): Promise<AccountActionResult> {
  const { supabase, user } = await requireUser('/account');
  const userEmail = user.email?.trim().toLowerCase();
  if (!userEmail) {
    return { ok: false, error: 'Could not verify your account email.' };
  }

  const parsed = ChangePasswordSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Please check your password details and try again.',
    };
  }

  const { currentPassword, password, captchaToken } = parsed.data;
  const trimmedToken = captchaToken?.trim() ?? '';
  const turnstileRequired = Boolean(process.env.TURNSTILE_SECRET_KEY?.trim());
  if (turnstileRequired && !trimmedToken) {
    return { ok: false, error: 'Please complete the security check and try again.' };
  }

  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email: userEmail,
    password: currentPassword,
    ...(trimmedToken ? { options: { captchaToken: trimmedToken } } : {}),
  });

  if (verifyError) {
    const message = verifyError.message ?? '';
    if (/captcha/i.test(message)) {
      return {
        ok: false,
        error: 'Security verification expired or failed. Please try again.',
      };
    }
    if (
      verifyError.status === 429 ||
      /rate limit|too many requests|only request this after/i.test(message)
    ) {
      return {
        ok: false,
        error: 'Too many attempts. Please wait a moment and try again.',
      };
    }
    if (
      verifyError.code === 'invalid_credentials' ||
      /invalid login credentials/i.test(message)
    ) {
      return { ok: false, error: 'Current password is incorrect.' };
    }

    console.error(
      'changePasswordAction signInWithPassword failed',
      verifyError.code ?? verifyError.status ?? 'unknown',
    );
    return { ok: false, error: 'Could not verify your current password. Please try again.' };
  }

  const { error: updateAuthError } = await supabase.auth.updateUser({
    password,
  });

  if (updateAuthError) {
    const message = updateAuthError.message ?? '';
    if (updateAuthError.code === 'same_password' || /different from the old password/i.test(message)) {
      return {
        ok: false,
        error: 'Your new password must be different from your current password.',
      };
    }

    console.error(
      'changePasswordAction updateUser failed',
      updateAuthError.code ?? updateAuthError.status ?? 'unknown',
    );
    return { ok: false, error: 'Could not update your password. Please try again.' };
  }

  const admin = createAdminSupabaseClient();

  const { error: profileError } = await admin
    .from('profiles')
    .update({ password_configured: true })
    .eq('id', user.id);

  if (profileError) {
    console.error('changePasswordAction profile update failed', profileError.code);
    return { ok: false, error: 'Could not finish updating your password. Please try again.' };
  }

  revalidatePath('/account');
  return { ok: true };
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
