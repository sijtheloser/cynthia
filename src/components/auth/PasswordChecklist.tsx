'use client';

import { useId, useState } from 'react';
import {
  evaluatePasswordChecklist,
  PASSWORD_MAX_LENGTH,
} from '@/lib/auth/password-schemas';

export interface PasswordChecklistProps {
  password: string;
  confirmPassword: string;
  onPasswordChange: (value: string) => void;
  onConfirmPasswordChange: (value: string) => void;
  passwordLabel?: string;
  confirmLabel?: string;
  passwordAutoComplete?: 'new-password' | 'current-password';
  disabled?: boolean;
  idPrefix?: string;
}

function EyeIcon({ open }: { open: boolean }) {
  if (open) {
    return (
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 3l18 18" />
      <path d="M10.6 10.6a3 3 0 0 0 4.2 4.2" />
      <path d="M9.9 5.3A9.8 9.8 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17.2 17.2 0 0 1-3.1 4" />
      <path d="M6.6 6.6A17.6 17.6 0 0 0 2.5 12s3.5 6.5 9.5 6.5a9.9 9.9 0 0 0 4.6-1.1" />
    </svg>
  );
}

export function PasswordChecklist({
  password,
  confirmPassword,
  onPasswordChange,
  onConfirmPasswordChange,
  passwordLabel = 'Password',
  confirmLabel = 'Confirm password',
  passwordAutoComplete = 'new-password',
  disabled = false,
  idPrefix,
}: PasswordChecklistProps) {
  const generatedId = useId();
  const prefix = idPrefix ?? generatedId;
  const passwordId = `${prefix}-password`;
  const confirmId = `${prefix}-confirm-password`;

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const checklist = evaluatePasswordChecklist(password, confirmPassword);

  const requirements = [
    { key: 'minLength', label: 'At least 8 characters', met: checklist.minLength },
    { key: 'hasUppercase', label: 'At least 1 uppercase letter (A–Z)', met: checklist.hasUppercase },
    { key: 'hasLowercase', label: 'At least 1 lowercase letter (a–z)', met: checklist.hasLowercase },
    { key: 'hasNumber', label: 'At least 1 number (0–9)', met: checklist.hasNumber },
    { key: 'passwordsMatch', label: 'Passwords match', met: checklist.passwordsMatch },
  ] as const;

  const showMismatchHelper = confirmPassword.length > 0 && !checklist.passwordsMatch;

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor={passwordId} className="block text-sm font-semibold" style={{ color: 'var(--ink)' }}>
          {passwordLabel}
        </label>
        <div className="relative flex items-center">
          <input
            id={passwordId}
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete={passwordAutoComplete}
            maxLength={PASSWORD_MAX_LENGTH}
            required
            disabled={disabled}
            value={password}
            onChange={(event) => onPasswordChange(event.target.value)}
            className="min-h-[48px] w-full rounded-2xl border pl-4 pr-14 text-base outline-none transition"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          />
          <button
            type="button"
            disabled={disabled}
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            aria-pressed={showPassword}
            className="absolute right-1 top-1/2 flex h-11 w-11 min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-xl transition disabled:opacity-50"
            style={{ color: 'var(--muted)' }}
          >
            <EyeIcon open={showPassword} />
          </button>
        </div>
      </div>

      <ul
        aria-label="Password requirements"
        className="space-y-2 rounded-2xl border px-3.5 py-3 text-sm"
        style={{
          background: 'var(--surface-2)',
          borderColor: 'var(--line)',
        }}
      >
        {requirements.map((item) => (
          <li
            key={item.key}
            data-met={item.met ? 'true' : 'false'}
            className="flex items-center gap-2.5"
          >
            {item.met ? (
              <svg
                viewBox="0 0 20 20"
                className="h-4 w-4 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                style={{ color: 'var(--ok)' }}
              >
                <path d="M4.5 10.5l3.5 3.5 7.5-8" />
              </svg>
            ) : (
              <svg
                viewBox="0 0 20 20"
                className="h-4 w-4 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                aria-hidden="true"
                style={{ color: 'var(--muted)' }}
              >
                <circle cx="10" cy="10" r="6" />
              </svg>
            )}
            <span
              className={item.met ? 'font-medium' : undefined}
              style={{ color: item.met ? 'var(--ink)' : 'var(--muted)' }}
            >
              {item.label}
            </span>
          </li>
        ))}
      </ul>

      <div className="space-y-1.5">
        <label htmlFor={confirmId} className="block text-sm font-semibold" style={{ color: 'var(--ink)' }}>
          {confirmLabel}
        </label>
        <div className="relative flex items-center">
          <input
            id={confirmId}
            name="confirmPassword"
            type={showConfirm ? 'text' : 'password'}
            autoComplete="new-password"
            maxLength={PASSWORD_MAX_LENGTH}
            required
            disabled={disabled}
            value={confirmPassword}
            onChange={(event) => onConfirmPasswordChange(event.target.value)}
            className="min-h-[48px] w-full rounded-2xl border pl-4 pr-14 text-base outline-none transition"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          />
          <button
            type="button"
            disabled={disabled}
            onClick={() => setShowConfirm((prev) => !prev)}
            aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
            aria-pressed={showConfirm}
            className="absolute right-1 top-1/2 flex h-11 w-11 min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-xl transition disabled:opacity-50"
            style={{ color: 'var(--muted)' }}
          >
            <EyeIcon open={showConfirm} />
          </button>
        </div>
        {showMismatchHelper ? (
          <p className="text-sm font-medium" style={{ color: 'var(--gold-ink)' }}>
            Passwords do not match yet.
          </p>
        ) : null}
      </div>
    </div>
  );
}
