import Link from 'next/link';
import { formatFullName, getUserInitials } from '@/lib/auth/password-schemas';

export interface AccountAvatarLinkProps {
  firstName?: string | null;
  lastName?: string | null;
  displayName?: string | null;
}

export function AccountAvatarLink({
  firstName,
  lastName,
  displayName,
}: AccountAvatarLinkProps) {
  const initials = getUserInitials(firstName, lastName, displayName);
  const fullName = formatFullName(firstName, lastName, displayName);
  const ariaLabel = fullName ? `Account and settings for ${fullName}` : 'Account and settings';

  return (
    <Link
      href="/account"
      aria-label={ariaLabel}
      className="grid h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 place-items-center rounded-full border text-sm font-semibold tracking-wide transition active:scale-[0.97]"
      style={
        initials
          ? {
              background: 'var(--royal)',
              borderColor: 'var(--royal)',
              color: 'var(--royal-ink)',
            }
          : {
              background: 'var(--surface)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }
      }
    >
      {initials ? (
        <span aria-hidden="true" data-testid="account-avatar-initials">
          {initials}
        </span>
      ) : (
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          data-testid="account-avatar-fallback"
        >
          <circle cx="12" cy="8.5" r="3.5" />
          <path d="M5.5 19.5c0-3.2 2.9-5.5 6.5-5.5s6.5 2.3 6.5 5.5" />
        </svg>
      )}
    </Link>
  );
}
