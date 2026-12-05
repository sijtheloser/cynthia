'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getCurrentUser, promoteVerifiedInitialAdmin } from '@/lib/auth/guards';
import { EmailInputSchema, PasswordWithConfirmSchema } from '@/lib/auth/password-schemas';
import { safeNextPath } from '@/lib/auth/safe-next-path';
import { lookupProfileByEmail, verifyTurnstileToken } from '@/lib/auth/server-auth';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const RequestPasswordResetCodeSchema = z.object({
  email: EmailInputSchema,
  captchaToken: z.string().optional(),
});

const VerifyPasswordResetCodeSchema = z.object({
  email: EmailInputSchema,
  token: z.string().trim().regex(/^\d{6}$/, 'Please enter the 6-digit code from your email.'),
});

const CompletePasswordResetSchema = z
  .object({
    nextPath: z.string().optional(),
  })
  .and(PasswordWithConfirmSchema);

export type RequestPasswordResetCodeResult =
  | { ok: true; email: string }
  | {
      ok: false;
      code:
        | 'INVALID_INPUT'
        | 'CAPTCHA_FAILED'
        | 'ACCOUNT_NOT_FOUND'
        | 'RATE_LIMITED'
        | 'SEND_FAILED';
      error: string;
      email?: string;
    };

export type VerifyPasswordResetCodeResult =
  | { ok: true; email: string }
  | { ok: false; error: string };

export type CompletePasswordResetResult =
  | { ok: true; redirectTo: string }
  | { ok: false; error: string };

export async function requestPasswordResetCodeAction(
  rawInput: unknown,
): Promise<RequestPasswordResetCodeResult> {
  const parsed = RequestPasswordResetCodeSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      error: parsed.error.issues[0]?.message ?? 'Please enter a valid email address.',
    };
  }

  const { email: normalizedEmail, captchaToken } = parsed.data;
  const trimmedToken = captchaToken?.trim() ?? '';

  const turnstileRequired = Boolean(process.env.TURNSTILE_SECRET_KEY?.trim());
  if (turnstileRequired && !trimmedToken) {
    return {
      ok: false,
      code: 'CAPTCHA_FAILED',
      error: 'Please complete the security check and try again.',
    };
  }

  const lookup = await lookupProfileByEmail(normalizedEmail);
  if (!lookup.ok) {
    return {
      ok: false,
      code: 'SEND_FAILED',
      error: lookup.error,
    };
  }

  if (!lookup.profile) {
    const captcha = await verifyTurnstileToken(trimmedToken);
    if (!captcha.ok) {
      return {
        ok: false,
        code: 'CAPTCHA_FAILED',
        error: captcha.error,
      };
    }

    return {
      ok: false,
      code: 'ACCOUNT_NOT_FOUND',
      email: normalizedEmail,
      error: "We couldn't find an account with this email. Create an account first to get started.",
    };
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: normalizedEmail,
    options: {
      shouldCreateUser: false,
      ...(trimmedToken ? { captchaToken: trimmedToken } : {}),
    },
  });

  if (error) {
    const message = error.message ?? '';
    if (/captcha/i.test(message)) {
      return {
        ok: false,
        code: 'CAPTCHA_FAILED',
        error: 'Security verification expired or failed. Please try again.',
      };
    }
    if (
      error.status === 429 ||
      /rate limit|security purposes|only request this after/i.test(message)
    ) {
      return {
        ok: false,
        code: 'RATE_LIMITED',
        error: 'Please wait 30 seconds before requesting another 6-digit code.',
      };
    }
    if (/signups not allowed|user not found/i.test(message)) {
      return {
        ok: false,
        code: 'ACCOUNT_NOT_FOUND',
        email: normalizedEmail,
        error: "We couldn't find an account with this email. Create an account first to get started.",
      };
    }

    console.error(
      'requestPasswordResetCodeAction signInWithOtp failed',
      error.code ?? error.status ?? 'unknown',
    );
    return {
      ok: false,
      code: 'SEND_FAILED',
      error: 'Could not send your reset code. Please check your email and try again.',
    };
  }

  return {
    ok: true,
    email: normalizedEmail,
  };
}

export async function verifyPasswordResetCodeAction(
  rawInput: unknown,
): Promise<VerifyPasswordResetCodeResult> {
  const parsed = VerifyPasswordResetCodeSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Please enter the 6-digit code from your email.',
    };
  }

  const { email, token } = parsed.data;
  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.verifyOtp({
    email,
    token,
    type: 'email',
  });

  if (error) {
    return {
      ok: false,
      error: 'That code did not match or has expired. Please try again.',
    };
  }

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return {
      ok: false,
      error: 'Could not verify your session. Please try again.',
    };
  }

  return {
    ok: true,
    email,
  };
}

export async function completePasswordResetAction(
  rawInput: unknown,
): Promise<CompletePasswordResetResult> {
  const { supabase, user } = await getCurrentUser();
  if (!user || !user.email_confirmed_at) {
    return {
      ok: false,
      error: 'Please verify your email address with the 6-digit reset code first.',
    };
  }

  const parsed = CompletePasswordResetSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Please check your new password and try again.',
    };
  }

  const { password, nextPath } = parsed.data;
  const safeTarget = safeNextPath(nextPath);
  const adminClient = createAdminSupabaseClient();

  const { error: authUpdateError } = await supabase.auth.updateUser({
    password,
  });

  if (authUpdateError) {
    const message = authUpdateError.message ?? '';
    if (authUpdateError.code === 'same_password' || /different from the old password/i.test(message)) {
      return {
        ok: false,
        error: 'Please choose a new password that is different from your previous password.',
      };
    }

    console.error(
      'completePasswordResetAction updateUser failed',
      authUpdateError.code ?? authUpdateError.status ?? 'unknown',
    );
    return {
      ok: false,
      error: 'Could not update your password. Please try again.',
    };
  }

  const { error: profileUpdateError } = await adminClient
    .from('profiles')
    .update({ password_configured: true })
    .eq('id', user.id);

  if (profileUpdateError) {
    console.error('completePasswordResetAction profile update failed', profileUpdateError.code);
    return {
      ok: false,
      error: 'Could not finish resetting your password. Please try again.',
    };
  }

  await promoteVerifiedInitialAdmin(user, adminClient);

  revalidatePath('/');
  revalidatePath('/account');
  const targetPathname = safeTarget.split('?')[0];
  if (targetPathname && targetPathname !== '/' && targetPathname !== '/account') {
    revalidatePath(targetPathname);
  }

  return {
    ok: true,
    redirectTo: safeTarget,
  };
}
