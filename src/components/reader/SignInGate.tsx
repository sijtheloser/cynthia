import { LoginForm } from '@/components/auth/LoginForm';

export interface SignInGateProps {
  nextPath: string;
  eyebrow?: string;
  title?: string;
  subtitle?: string | null;
}

export function SignInGate({
  nextPath,
  eyebrow = 'Welcome to SAINTLY',
  title = 'Sign in to read & pray',
  subtitle = 'Enter your email for a quick 6-digit code, or continue with Google. No password needed.',
}: SignInGateProps) {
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
          <div>
            <span className="font-serif-display text-2xl font-semibold tracking-tight" style={{ color: 'var(--ink)' }}>
              SAINTLY
            </span>
          </div>
        </header>

        <section className="space-y-2.5">
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="font-serif-display text-3xl font-medium leading-tight" style={{ color: 'var(--ink)' }}>
            {title}
          </h1>
          {subtitle ? (
            <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
              {subtitle}
            </p>
          ) : null}
        </section>

        <section className="card-surface p-5">
          <LoginForm nextPath={nextPath} compact />
        </section>
      </div>

      <p className="pt-6 text-center text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
        Your favourites, nine-day novenas, and private prayer intentions stay synced cleanly across your devices.
      </p>
    </div>
  );
}
