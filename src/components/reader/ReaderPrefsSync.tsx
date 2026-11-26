'use client';

import { useEffect } from 'react';
import { getReaderStepStorageKey } from '@/lib/offline/purge';

export type ThemePreference = 'system' | 'light' | 'dark';

export interface ReaderPrefsSyncProps {
  userId: string;
  readerStep: number;
  themePref: ThemePreference;
}

const READER_SCALES = [0.9, 1, 1.15, 1.3] as const;

function applyThemeColorMeta(pref: ThemePreference) {
  const resolvedDark =
    pref === 'dark' ||
    (pref === 'system' &&
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  let themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])');
  if (!themeMeta) {
    themeMeta = document.createElement('meta');
    themeMeta.name = 'theme-color';
    document.head.appendChild(themeMeta);
  }
  themeMeta.content = resolvedDark ? '#081830' : '#f5f8fc';
}

export function ReaderPrefsSync({ userId, readerStep, themePref }: ReaderPrefsSyncProps) {
  useEffect(() => {
    const safeStep = Math.max(0, Math.min(READER_SCALES.length - 1, Math.trunc(readerStep)));
    const scale = READER_SCALES[safeStep] ?? 1;
    const root = document.documentElement;

    root.style.setProperty('--reader-scale', String(scale));

    if (themePref === 'system') {
      root.removeAttribute('data-theme');
    } else {
      root.setAttribute('data-theme', themePref);
    }

    applyThemeColorMeta(themePref);

    try {
      localStorage.setItem(getReaderStepStorageKey(userId), String(safeStep));
    } catch {
      // Ignore storage errors in restricted private browsing modes.
    }

    if (themePref !== 'system' || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => applyThemeColorMeta('system');

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }

    return undefined;
  }, [userId, readerStep, themePref]);

  return null;
}
