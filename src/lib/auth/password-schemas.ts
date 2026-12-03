import { z } from 'zod';

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export interface PasswordChecklistState {
  minLength: boolean;
  hasUppercase: boolean;
  hasLowercase: boolean;
  hasNumber: boolean;
  allRulesMet: boolean;
  passwordsMatch: boolean;
}

export function evaluatePasswordChecklist(
  password: string,
  confirmPassword?: string,
): PasswordChecklistState {
  const minLength = password.length >= PASSWORD_MIN_LENGTH;
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const allRulesMet = minLength && hasUppercase && hasLowercase && hasNumber;
  const passwordsMatch =
    confirmPassword !== undefined ? password.length > 0 && password === confirmPassword : false;

  return {
    minLength,
    hasUppercase,
    hasLowercase,
    hasNumber,
    allRulesMet,
    passwordsMatch,
  };
}

export const PasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, 'Use at least 8 characters.')
  .max(PASSWORD_MAX_LENGTH, 'Use 128 characters or fewer.')
  .refine((value) => /[A-Z]/.test(value), 'Include at least 1 uppercase letter.')
  .refine((value) => /[a-z]/.test(value), 'Include at least 1 lowercase letter.')
  .refine((value) => /[0-9]/.test(value), 'Include at least 1 number.');

export const PasswordWithConfirmSchema = z
  .object({
    password: PasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

export const PersonNameSchema = z
  .string()
  .trim()
  .min(1, 'This field is required.')
  .max(60, 'Must be 60 characters or fewer.');

export const ProfileNamesSchema = z.object({
  firstName: PersonNameSchema,
  lastName: PersonNameSchema,
});

export const EmailInputSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Please enter a valid email address.')
  .max(254, 'Email address is too long.');

function firstCodePointUpper(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  const [firstChar] = Array.from(trimmed);
  return firstChar ? firstChar.toUpperCase() : '';
}

export function formatFullName(
  firstName: string | null | undefined,
  lastName: string | null | undefined,
  fallbackDisplayName?: string | null,
): string {
  const first = firstName?.trim() ?? '';
  const last = lastName?.trim() ?? '';
  const combined = [first, last].filter(Boolean).join(' ');
  if (combined) {
    return combined;
  }
  return fallbackDisplayName?.trim() ?? '';
}

export function getUserInitials(
  firstName: string | null | undefined,
  lastName: string | null | undefined,
  fallbackDisplayName?: string | null,
): string {
  const first = firstName?.trim() ?? '';
  const last = lastName?.trim() ?? '';

  if (first || last) {
    return `${firstCodePointUpper(first)}${firstCodePointUpper(last)}`;
  }

  const fallback = fallbackDisplayName?.trim() ?? '';
  if (!fallback) {
    return '';
  }

  const parts = fallback.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return firstCodePointUpper(parts[0] ?? '');
  }

  return `${firstCodePointUpper(parts[0] ?? '')}${firstCodePointUpper(parts[1] ?? '')}`;
}
