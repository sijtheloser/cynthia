import type { SupabaseClient, User } from '@supabase/supabase-js';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { safeNextPath } from '@/lib/auth/safe-next-path';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import type { Database } from '@/lib/supabase/database.types';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export { isEmbeddedWebView } from '@/lib/auth/webview';

export function parseInitialAdminEmails(raw: string | undefined = process.env.INITIAL_ADMIN_EMAILS): Set<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
  );
}

/**
 * Idempotently promotes a verified user whose email is listed in INITIAL_ADMIN_EMAILS
 * to role = 'admin' using the server-only service role client.
 */
export async function promoteVerifiedInitialAdmin(
  user: Pick<User, 'id' | 'email' | 'email_confirmed_at'>,
  adminClient?: SupabaseClient<Database>,
): Promise<boolean> {
  const email = user.email?.trim().toLowerCase();
  if (!email || !user.email_confirmed_at) {
    return false;
  }

  const allowlist = parseInitialAdminEmails();
  if (!allowlist.has(email)) {
    return false;
  }

  let client = adminClient;
  if (!client) {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return false;
    }
    client = createAdminSupabaseClient();
  }

  const { data: profile, error: lookupError } = await client
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  if (lookupError || !profile || profile.role === 'admin') {
    return false;
  }

  const { error: updateError } = await client
    .from('profiles')
    .update({ role: 'admin' })
    .eq('id', user.id)
    .eq('role', 'user');

  if (updateError) {
    console.error('promoteVerifiedInitialAdmin failed', updateError.code);
    return false;
  }

  return true;
}

export type CurrentUserProfile = Pick<
  Database['public']['Tables']['profiles']['Row'],
  | 'id'
  | 'email'
  | 'first_name'
  | 'last_name'
  | 'display_name'
  | 'role'
  | 'password_configured'
  | 'reader_step'
  | 'theme_pref'
>;

export const getCurrentUser = cache(
  async (): Promise<{
    supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>;
    user: User | null;
  }> => {
    const supabase = await createServerSupabaseClient();
    try {
      const { data, error } = await supabase.auth.getUser();
      if (error) {
        return { supabase, user: null };
      }
      return { supabase, user: data.user };
    } catch {
      return { supabase, user: null };
    }
  },
);

export const getCurrentUserProfile = cache(async (): Promise<CurrentUserProfile | null> => {
  const { supabase, user } = await getCurrentUser();
  if (!user) {
    return null;
  }

  const { data, error } = await supabase
    .from('profiles')
    .select(
      'id, email, first_name, last_name, display_name, role, password_configured, reader_step, theme_pref',
    )
    .eq('id', user.id)
    .maybeSingle();

  if (error) {
    console.error('getCurrentUserProfile failed', error.code);
    return null;
  }

  return data ?? null;
});

export async function requireUser(nextPath = '/') {
  const { supabase, user } = await getCurrentUser();
  if (!user) {
    const safeTarget = safeNextPath(nextPath);
    redirect(`/login?next=${encodeURIComponent(safeTarget)}`);
  }
  return { supabase, user };
}

export async function requireAdmin() {
  const { supabase, user } = await requireUser('/admin');
  const profile = await getCurrentUserProfile();

  if (profile?.role !== 'admin') {
    redirect('/');
  }

  return { supabase, user };
}
