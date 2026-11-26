import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/auth/LoginForm';
import { getCurrentUser } from '@/lib/auth/guards';
import { safeNextPath } from '@/lib/auth/safe-next-path';

export const dynamic = 'force-dynamic';

interface LoginPageProps {
  searchParams: Promise<{ next?: string; error?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextPath = safeNextPath(params.next);

  try {
    const { user } = await getCurrentUser();
    if (user) {
      redirect(nextPath);
    }
  } catch (err) {
    if (typeof err === 'object' && err !== null && 'digest' in err) {
      throw err;
    }
  }

  const initialError =
    params.error === 'auth_callback_failed'
      ? 'Sign-in link expired or could not be verified. Please request a fresh 6-digit code.'
      : null;

  return (
    <div className="app-shell flex min-h-[100dvh] flex-col justify-between px-5 py-8">
      <div className="space-y-6">
        <header className="flex items-center gap-3 border-b pb-4" style={{ borderColor: 'var(--line)' }}>
          <span
            className="grid h-10 w-10 place-items-center rounded-xl text-sm font-bold"
            style={{ background: 'var(--royal)', color: 'var(--gold)' }}
            aria-hidden="true"
          >
            ✝
          </span>
          <span className="font-serif-display text-2xl font-semibold tracking-tight" style={{ color: 'var(--ink)' }}>
            SAINTLY
          </span>
        </header>

        <section className="space-y-2.5">
          <p className="eyebrow">Welcome</p>
          <h1 className="font-serif-display text-4xl font-medium leading-tight" style={{ color: 'var(--ink)' }}>
            Walk with a saint today.
          </h1>
          <p className="text-base leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
            Sign in with a 6-digit code sent to your email or with Google — no password to remember.
          </p>
        </section>

        <section className="card-surface p-5">
          <LoginForm nextPath={nextPath} initialError={initialError} />
        </section>
      </div>

      <p className="pt-6 text-center text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
        Private favourites and nine-day novenas belong strictly to your personal account.
      </p>
    </div>
  );
}
