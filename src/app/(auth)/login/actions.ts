'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { promoteVerifiedInitialAdmin } from '@/lib/auth/guards';
import { EmailInputSchema, PASSWORD_MAX_LENGTH } from '@/lib/auth/password-schemas';
import { safeNextPath } from '@/lib/auth/safe-next-path';
import { lookupProfileByEmail, verifyTurnstileToken } from '@/lib/auth/server-auth';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const LoginWithPasswordSchema = z.object({
  email: EmailInputSchema,
  password: z
    .string()
    .min(1, 'Please enter your password.')
    .max(PASSWORD_MAX_LENGTH, 'Password is too long.'),
  nextPath: z.string().optional(),
  captchaToken: z.string().optional(),
});

export type LoginWithPasswordResult =
  | { ok: true; redirectTo: string }
  | {
      ok: false;
      code:
        | 'INVALID_INPUT'
        | 'CAPTCHA_FAILED'
        | 'ACCOUNT_NOT_FOUND'
        | 'REGISTRATION_INCOMPLETE'
        | 'INVALID_PASSWORD'
        | 'RATE_LIMITED'
        | 'LOGIN_FAILED';
      error: string;
      email?: string;
    };

export async function loginWithPasswordAction(
  rawInput: unknown,
): Promise<LoginWithPasswordResult> {
  const parsed = LoginWithPasswordSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      error: parsed.error.issues[0]?.message ?? 'Please enter your email and password.',
    };
  }

  const { email: normalizedEmail, password, nextPath, captchaToken } = parsed.data;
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
      code: 'LOGIN_FAILED',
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

  if (!lookup.profile.password_configured) {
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
      code: 'REGISTRATION_INCOMPLETE',
      email: normalizedEmail,
      error:
        'Your account setup is not finished yet. Continue registration to verify your email and choose a password.',
    };
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: normalizedEmail,
    password,
    ...(trimmedToken ? { options: { captchaToken: trimmedToken } } : {}),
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
    if (error.code === 'email_not_confirmed' || /email not confirmed/i.test(message)) {
      return {
        ok: false,
        code: 'REGISTRATION_INCOMPLETE',
        email: normalizedEmail,
        error: 'Please verify your email address to finish setting up your account.',
      };
    }
    if (
      error.status === 429 ||
      /rate limit|too many requests|only request this after/i.test(message)
    ) {
      return {
        ok: false,
        code: 'RATE_LIMITED',
        error: 'Too many sign-in attempts. Please wait a moment and try again.',
      };
    }
    if (error.code === 'invalid_credentials' || /invalid login credentials/i.test(message)) {
      return {
        ok: false,
        code: 'INVALID_PASSWORD',
        error: 'Incorrect password. Please try again or reset your password.',
      };
    }

    console.error(
      'loginWithPasswordAction signInWithPassword failed',
      error.code ?? error.status ?? 'unknown',
    );
    return {
      ok: false,
      code: 'LOGIN_FAILED',
      error: 'Could not sign in right now. Please try again.',
    };
  }

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return {
      ok: false,
      code: 'LOGIN_FAILED',
      error: 'Could not verify your session. Please try again.',
    };
  }

  await promoteVerifiedInitialAdmin(userData.user);

  const redirectTo = safeNextPath(nextPath);
  revalidatePath('/');
  revalidatePath('/account');
  const targetPathname = redirectTo.split('?')[0];
  if (targetPathname && targetPathname !== '/' && targetPathname !== '/account') {
    revalidatePath(targetPathname);
  }

  return {
    ok: true,
    redirectTo,
  };
}
