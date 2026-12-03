import Link from 'next/link';
import { redirect } from 'next/navigation';
import { RegisterForm, type RegisterStep } from '@/components/auth/RegisterForm';
import { getCurrentUser } from '@/lib/auth/guards';
import { safeNextPath } from '@/lib/auth/safe-next-path';

export const dynamic = 'force-dynamic';

interface RegisterPageProps {
  searchParams: Promise<{ next?: string; email?: string }>;
}

export default async function RegisterPage({ searchParams }: RegisterPageProps) {
  const params = await searchParams;
  const nextPath = safeNextPath(params.next);
  const prefillEmail = typeof params.email === 'string' ? params.email.trim() : '';

  let initialStep: RegisterStep = 'details';
  let initialEmail = prefillEmail;
  let initialFirstName = '';
  let initialLastName = '';

  try {
    const { supabase, user } = await getCurrentUser();
    if (user) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('first_name, last_name, password_configured')
        .eq('id', user.id)
        .maybeSingle();

      if (profile?.password_configured === true) {
        redirect(nextPath);
      }

      if (!profile?.password_configured && user.email_confirmed_at) {
        initialStep = 'password';
        initialEmail = user.email ?? prefillEmail;
        initialFirstName = profile?.first_name ?? '';
        initialLastName = profile?.last_name ?? '';
      }
    }
  } catch (err) {
    if (typeof err === 'object' && err !== null && 'digest' in err) {
      throw err;
    }
  }

  return (
    <div className="app-shell flex min-h-[100dvh] flex-col justify-between px-5 py-8">
      <div className="space-y-6">
        <header className="border-b pb-4" style={{ borderColor: 'var(--line)' }}>
          <Link href="/" className="inline-flex min-h-[44px] items-center gap-3">
            <span
              className="grid h-10 w-10 place-items-center rounded-xl text-sm font-bold"
              style={{ background: 'var(--royal)', color: 'var(--gold)' }}
              aria-hidden="true"
            >
              ✝
            </span>
            <span
              className="font-serif-display text-2xl font-semibold tracking-tight"
              style={{ color: 'var(--ink)' }}
            >
              SAINTLY
            </span>
          </Link>
        </header>

        <section className="space-y-2.5">
          <p className="eyebrow">Create Account</p>
          <h1 className="font-serif-display text-4xl font-medium leading-tight" style={{ color: 'var(--ink)' }}>
            Begin your daily devotion.
          </h1>
          <p className="text-base leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
            Verify your email and choose a personal password to save favourite saints and track nine-day novenas.
          </p>
        </section>

        <section className="card-surface p-5">
          <RegisterForm
            nextPath={nextPath}
            initialStep={initialStep}
            initialEmail={initialEmail}
            initialFirstName={initialFirstName}
            initialLastName={initialLastName}
          />
        </section>
      </div>

      <p className="pt-6 text-center text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
        Private favourites and nine-day novenas belong strictly to your personal account.
      </p>
    </div>
  );
}
