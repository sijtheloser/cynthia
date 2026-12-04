import type { EmailOtpType } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { promoteVerifiedInitialAdmin } from '@/lib/auth/guards';
import { safeNextPath } from '@/lib/auth/safe-next-path';
import { createServerSupabaseClient } from '@/lib/supabase/server';

const VALID_EMAIL_OTP_TYPES = new Set<EmailOtpType>([
  'email',
  'magiclink',
  'signup',
  'recovery',
  'invite',
  'email_change',
]);

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const tokenHash = requestUrl.searchParams.get('token_hash');
  const rawType = requestUrl.searchParams.get('type');
  const nextPath = safeNextPath(requestUrl.searchParams.get('next'));

  const failureRedirect = () => {
    const failUrl = new URL('/login', request.url);
    failUrl.searchParams.set('error', 'auth_callback_failed');
    failUrl.searchParams.set('next', nextPath);
    return NextResponse.redirect(failUrl);
  };

  try {
    const supabase = await createServerSupabaseClient();

    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) return failureRedirect();
    } else if (tokenHash && rawType && VALID_EMAIL_OTP_TYPES.has(rawType as EmailOtpType)) {
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: rawType as EmailOtpType,
      });
      if (error) return failureRedirect();
    } else {
      return failureRedirect();
    }

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return failureRedirect();
    }

    await promoteVerifiedInitialAdmin(user);

    const { data: profile } = await supabase
      .from('profiles')
      .select('password_configured')
      .eq('id', user.id)
      .maybeSingle();

    if (!profile?.password_configured) {
      const registerUrl = new URL('/register', request.url);
      if (nextPath !== '/') {
        registerUrl.searchParams.set('next', nextPath);
      }
      return NextResponse.redirect(registerUrl);
    }

    return NextResponse.redirect(new URL(nextPath, request.url));
  } catch {
    return failureRedirect();
  }
}
