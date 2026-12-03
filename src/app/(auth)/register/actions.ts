'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getCurrentUser, promoteVerifiedInitialAdmin } from '@/lib/auth/guards';
import {
  EmailInputSchema,
  formatFullName,
  PasswordWithConfirmSchema,
  ProfileNamesSchema,
} from '@/lib/auth/password-schemas';
import { safeNextPath } from '@/lib/auth/safe-next-path';
import { lookupProfileByEmail, verifyTurnstileToken } from '@/lib/auth/server-auth';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const RequestRegistrationCodeSchema = ProfileNamesSchema.extend({
  email: EmailInputSchema,
  captchaToken: z.string().optional(),
});

const VerifyRegistrationCodeSchema = z.object({
  email: EmailInputSchema,
  token: z.string().trim().regex(/^\d{6}$/, 'Please enter the 6-digit code from your email.'),
});

const CompleteRegistrationSchema = ProfileNamesSchema.extend({
  nextPath: z.string().optional(),
}).and(PasswordWithConfirmSchema);

export type RequestRegistrationCodeResult =
  | { ok: true; email: string; firstName: string; lastName: string }
  | {
      ok: false;
      code: 'INVALID_INPUT' | 'CAPTCHA_FAILED' | 'ACCOUNT_EXISTS' | 'RATE_LIMITED' | 'SEND_FAILED';
      error: string;
      email?: string;
    };

export type VerifyRegistrationCodeResult =
  | { ok: true; email: string }
  | { ok: false; error: string };

export type CompleteRegistrationResult =
  | { ok: true; redirectTo: string }
  | { ok: false; error: string };

export async function requestRegistrationCodeAction(
  rawInput: unknown,
): Promise<RequestRegistrationCodeResult> {
  const parsed = RequestRegistrationCodeSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      error: parsed.error.issues[0]?.message ?? 'Please check your details and try again.',
    };
  }

  const { firstName, lastName, email: normalizedEmail, captchaToken } = parsed.data;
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

  if (lookup.profile?.password_configured === true) {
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
      code: 'ACCOUNT_EXISTS',
      email: normalizedEmail,
      error: 'An account with this email already exists. Please sign in instead.',
    };
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: normalizedEmail,
    options: {
      shouldCreateUser: true,
      data: {
        first_name: firstName,
        last_name: lastName,
      },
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

    console.error(
      'requestRegistrationCodeAction signInWithOtp failed',
      error.code ?? error.status ?? 'unknown',
    );
    return {
      ok: false,
      code: 'SEND_FAILED',
      error: 'Could not send your verification code. Please check your email and try again.',
    };
  }

  return {
    ok: true,
    email: normalizedEmail,
    firstName,
    lastName,
  };
}

export async function verifyRegistrationCodeAction(
  rawInput: unknown,
): Promise<VerifyRegistrationCodeResult> {
  const parsed = VerifyRegistrationCodeSchema.safeParse(rawInput);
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

export async function completeRegistrationAction(
  rawInput: unknown,
): Promise<CompleteRegistrationResult> {
  const { user } = await getCurrentUser();
  if (!user || !user.email_confirmed_at) {
    return {
      ok: false,
      error: 'Please verify your email address with the 6-digit code first.',
    };
  }

  const parsed = CompleteRegistrationSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Please check your account details and try again.',
    };
  }

  const { firstName, lastName, password, nextPath } = parsed.data;
  const adminClient = createAdminSupabaseClient();

  const { data: existingProfile, error: profileLookupError } = await adminClient
    .from('profiles')
    .select('password_configured')
    .eq('id', user.id)
    .maybeSingle();

  if (profileLookupError) {
    console.error('completeRegistrationAction profile lookup failed', profileLookupError.code);
    return {
      ok: false,
      error: 'Could not complete your registration. Please try again.',
    };
  }

  if (existingProfile?.password_configured === true) {
    return {
      ok: false,
      error: 'Your account is already set up. Manage your password in Account settings.',
    };
  }

  const displayName = formatFullName(firstName, lastName);
  const safeTarget = safeNextPath(nextPath);

  const { error: authUpdateError } = await adminClient.auth.admin.updateUserById(user.id, {
    password,
    user_metadata: {
      first_name: firstName,
      last_name: lastName,
      full_name: displayName,
    },
  });

  if (authUpdateError) {
    console.error(
      'completeRegistrationAction updateUserById failed',
      authUpdateError.code ?? authUpdateError.status ?? 'unknown',
    );
    return {
      ok: false,
      error: 'Could not save your password. Please try again.',
    };
  }

  const { error: profileUpdateError } = await adminClient
    .from('profiles')
    .update({
      first_name: firstName,
      last_name: lastName,
      display_name: displayName,
      password_configured: true,
    })
    .eq('id', user.id);

  if (profileUpdateError) {
    console.error('completeRegistrationAction profile update failed', profileUpdateError.code);
    return {
      ok: false,
      error: 'Could not save your profile details. Please try again.',
    };
  }

  await promoteVerifiedInitialAdmin(user, adminClient);

  revalidatePath('/');
  revalidatePath('/account');

  return {
    ok: true,
    redirectTo: safeTarget,
  };
}
