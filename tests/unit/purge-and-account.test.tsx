import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountSettings } from '@/components/reader/AccountSettings';
import { getReaderStepStorageKey, purgeClientSessionData } from '@/lib/offline/purge';

const mockReplace = vi.fn();
const mockRefresh = vi.fn();
const mockSignOut = vi.fn();
const mockUpdatePreferences = vi.fn();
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
    mockReplace.mockReset();
    mockRefresh.mockReset();
    mockSignOut.mockReset().mockResolvedValue({ error: null });
    mockUpdatePreferences.mockReset().mockResolvedValue({ ok: true, readerStep: 2, themePref: 'dark' });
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
});
