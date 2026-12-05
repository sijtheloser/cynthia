import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountSettings } from '@/components/reader/AccountSettings';
import { getReaderStepStorageKey, purgeClientSessionData } from '@/lib/offline/purge';

const mockReplace = vi.fn();
const mockRefresh = vi.fn();
const mockSignOut = vi.fn();
const mockUpdatePreferences = vi.fn();
const mockUpdateProfileNames = vi.fn();
const mockChangePassword = vi.fn();
const mockDeleteAccount = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: mockReplace,
    refresh: mockRefresh,
  }),
}));

vi.mock('@/lib/supabase/client', () => ({
  createBrowserSupabaseClient: () => ({
    auth: {
      signOut: mockSignOut,
    },
  }),
}));

vi.mock('@/app/(reader)/account/actions', () => ({
  updatePreferencesAction: (...args: unknown[]) => mockUpdatePreferences(...args),
  updateProfileNamesAction: (...args: unknown[]) => mockUpdateProfileNames(...args),
  changePasswordAction: (...args: unknown[]) => mockChangePassword(...args),
  deleteMyAccountAction: (...args: unknown[]) => mockDeleteAccount(...args),
}));

describe('purgeClientSessionData', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('wipes dynamic page caches, IndexedDB, and saintly:* localStorage keys only', async () => {
    const deleteCache = vi.fn().mockResolvedValue(true);
    vi.stubGlobal('caches', {
      keys: vi.fn().mockResolvedValue(['saintly-pages-html-v1', 'saintly-pages-rsc-v1', 'serwist-precache-v1']),
      delete: deleteCache,
    });

    const deleteDb = vi.fn(() => {
      const req: { onsuccess?: () => void } = {};
      queueMicrotask(() => req.onsuccess?.());
      return req;
    });
    vi.stubGlobal('indexedDB', { deleteDatabase: deleteDb });

    const store = new Map<string, string>([
      [getReaderStepStorageKey('user-1'), '2'],
      ['saintly:offline-sync', '1'],
      ['unrelated-key', 'keep'],
    ]);
    vi.stubGlobal('localStorage', {
      get length() {
        return store.size;
      },
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      removeItem: (k: string) => {
        store.delete(k);
      },
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      getItem: (k: string) => store.get(k) ?? null,
    });

    await purgeClientSessionData();

    expect(deleteCache).toHaveBeenCalledWith('saintly-pages-html-v1');
    expect(deleteCache).toHaveBeenCalledWith('saintly-pages-rsc-v1');
    expect(deleteCache).not.toHaveBeenCalledWith('serwist-precache-v1');
    expect(deleteDb).toHaveBeenCalledWith('saintly-offline');
    expect(store.has(getReaderStepStorageKey('user-1'))).toBe(false);
    expect(store.has('saintly:offline-sync')).toBe(false);
    expect(store.get('unrelated-key')).toBe('keep');
  });
});

describe('AccountSettings', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', '');
    mockReplace.mockReset();
    mockRefresh.mockReset();
    mockSignOut.mockReset().mockResolvedValue({ error: null });
    mockUpdatePreferences.mockReset().mockResolvedValue({ ok: true, readerStep: 2, themePref: 'dark' });
    mockUpdateProfileNames.mockReset().mockResolvedValue({
      ok: true,
      firstName: 'Clara',
      lastName: 'Vega',
      displayName: 'Clara Vega',
    });
    mockChangePassword.mockReset().mockResolvedValue({ ok: true });
    mockDeleteAccount.mockReset().mockResolvedValue({ ok: true });
    vi.stubGlobal('caches', { keys: vi.fn().mockResolvedValue([]), delete: vi.fn() });
    vi.stubGlobal('localStorage', {
      length: 0,
      key: () => null,
      removeItem: vi.fn(),
      setItem: vi.fn(),
      getItem: () => null,
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('shows Curator Admin link only for admin role and saves preferences', async () => {
    const { rerender } = render(
      <AccountSettings
        userId="u1"
        email="relative@example.com"
        displayName="Relative"
        role="user"
        initialReaderStep={1}
        initialThemePref="system"
      />,
    );

    expect(screen.queryByRole('link', { name: /open curator admin/i })).not.toBeInTheDocument();

    rerender(
      <AccountSettings
        userId="u1"
        email="admin@example.com"
        displayName="Curator"
        role="admin"
        initialReaderStep={1}
        initialThemePref="system"
      />,
    );

    expect(screen.getByRole('link', { name: /open curator admin/i })).toHaveAttribute('href', '/admin');

    fireEvent.click(screen.getByRole('button', { name: 'Large' }));
    await waitFor(() => {
      expect(mockUpdatePreferences).toHaveBeenCalledWith({ readerStep: 2, themePref: 'system' });
    });
    expect(document.documentElement.style.getPropertyValue('--reader-scale')).toBe('1.15');
  });

  it('signs out, purges client caches, and redirects to /login', async () => {
    render(
      <AccountSettings
        userId="u1"
        email="relative@example.com"
        displayName={null}
        role="user"
        initialReaderStep={1}
        initialThemePref="system"
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /sign out/i }));

    await waitFor(() => {
      expect(mockSignOut).toHaveBeenCalled();
      expect(mockReplace).toHaveBeenCalledWith('/login');
      expect(mockRefresh).toHaveBeenCalled();
    });
  });

  it('edits First Name & Last Name, updates displayed profile name, and calls router.refresh', async () => {
    render(
      <AccountSettings
        userId="u1"
        email="maria@example.com"
        firstName="Maria"
        lastName="Santos"
        displayName="Maria Santos"
        role="user"
        initialReaderStep={1}
        initialThemePref="system"
      />,
    );

    expect(screen.getByText('Maria Santos')).toBeInTheDocument();
    const saveBtn = screen.getByRole('button', { name: 'Save name' });
    expect(saveBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText('First Name'), { target: { value: 'Clara' } });
    fireEvent.change(screen.getByLabelText('Last Name'), { target: { value: 'Vega' } });
    expect(saveBtn).toBeEnabled();

    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(mockUpdateProfileNames).toHaveBeenCalledWith({
        firstName: 'Clara',
        lastName: 'Vega',
      });
      expect(mockRefresh).toHaveBeenCalledTimes(1);
    });

    expect(screen.getByText('Clara Vega')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Your name has been updated.');
  });

  it('expands collapsible Change Password, enforces 4-rule PasswordChecklist, handles errors, and collapses on success', async () => {
    mockChangePassword
      .mockResolvedValueOnce({ ok: false, error: 'Current password is incorrect.' })
      .mockResolvedValueOnce({ ok: true });

    render(
      <AccountSettings
        userId="u1"
        email="maria@example.com"
        firstName="Maria"
        lastName="Santos"
        displayName="Maria Santos"
        role="user"
        initialReaderStep={1}
        initialThemePref="system"
      />,
    );

    const toggleBtn = screen.getByRole('button', { name: /change password/i });
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByLabelText('Current password')).not.toBeInTheDocument();

    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');

    const currentPwInput = screen.getByLabelText('Current password') as HTMLInputElement;
    const currentToggle = screen.getByRole('button', { name: 'Show current password' });
    expect(currentToggle).toHaveClass('min-h-[44px]', 'min-w-[44px]');
    fireEvent.click(currentToggle);
    expect(currentPwInput.type).toBe('text');

    const updateBtn = screen.getByRole('button', { name: 'Update password' });
    expect(updateBtn).toBeDisabled();

    fireEvent.change(currentPwInput, { target: { value: 'WrongPass1' } });
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'weak' } });
    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'weak' } });
    expect(updateBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'Saintly2027' } });
    fireEvent.change(screen.getByLabelText('Confirm new password'), {
      target: { value: 'Saintly2027' },
    });
    expect(updateBtn).toBeEnabled();

    fireEvent.click(updateBtn);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Current password is incorrect.');
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');

    fireEvent.change(currentPwInput, { target: { value: 'Saintly2026' } });
    fireEvent.click(updateBtn);

    await waitFor(() => {
      expect(mockChangePassword).toHaveBeenLastCalledWith({
        currentPassword: 'Saintly2026',
        password: 'Saintly2027',
        confirmPassword: 'Saintly2027',
      });
    });

    expect(screen.getByRole('status')).toHaveTextContent('Password updated successfully.');
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
  });
});
