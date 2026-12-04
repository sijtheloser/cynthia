import Link from 'next/link';
import { ForgotPasswordForm } from '@/components/auth/ForgotPasswordForm';
import { safeNextPath } from '@/lib/auth/safe-next-path';

export const dynamic = 'force-dynamic';

interface ForgotPasswordPageProps {
  searchParams: Promise<{ next?: string; email?: string }>;
}

export default async function ForgotPasswordPage({ searchParams }: ForgotPasswordPageProps) {
  const params = await searchParams;
  const nextPath = safeNextPath(params.next);
  const prefillEmail = typeof params.email === 'string' ? params.email.trim() : '';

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
          <p className="eyebrow">Reset Password</p>
          <h1 className="font-serif-display text-4xl font-medium leading-tight" style={{ color: 'var(--ink)' }}>
            Choose a new password.
          </h1>
          <p className="text-base leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
            Enter your email to receive a 6-digit verification code and set a new password right here.
          </p>
        </section>

        <section className="card-surface p-5">
          <ForgotPasswordForm nextPath={nextPath} initialEmail={prefillEmail} />
        </section>
      </div>

      <p className="pt-6 text-center text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
        Private favourites and nine-day novenas belong strictly to your personal account.
      </p>
    </div>
  );
}
