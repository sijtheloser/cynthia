'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { FAVOURITE_DELTA_EVENT } from '@/lib/saints/favourite-events';

export interface TabBarProps {
  favouriteCount: number;
}

interface TabItem {
  href: string;
  label: string;
  isActive: (pathname: string) => boolean;
  icon: ReactNode;
  badgeCount?: number;
}

const SAINT_ROUTE_PATTERN = /^\/saints\/[^/]+(\/prayers)?$/;

export function shouldShowReaderTabBar(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return (
    normalized === '/' ||
    normalized === '/saints' ||
    SAINT_ROUTE_PATTERN.test(normalized) ||
    normalized === '/prayers' ||
    normalized === '/favourites'
  );
}

export function TabBar({ favouriteCount }: TabBarProps) {
  const pathname = usePathname();
  const [displayCount, setDisplayCount] = useState(favouriteCount);

  useEffect(() => {
    setDisplayCount(favouriteCount);
  }, [favouriteCount]);

  useEffect(() => {
    function handleFavouriteDelta(event: Event) {
      const detail = (event as CustomEvent<unknown>).detail;
      if (detail === 1 || detail === -1) {
        setDisplayCount((prev) => Math.max(0, prev + detail));
      }
    }
    window.addEventListener(FAVOURITE_DELTA_EVENT, handleFavouriteDelta);
    return () => {
      window.removeEventListener(FAVOURITE_DELTA_EVENT, handleFavouriteDelta);
    };
  }, []);

  if (!shouldShowReaderTabBar(pathname)) {
    return null;
  }

  const normalized = pathname && pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname ?? '/';

  const tabs: TabItem[] = [
    {
      href: '/',
      label: 'Today',
      isActive: (path) => path === '/',
      icon: (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.5 1.5M17.2 17.2l1.5 1.5M5.3 18.7l1.5-1.5M17.2 6.8l1.5-1.5" />
        </svg>
      ),
    },
    {
      href: '/saints',
      label: 'Saints',
      isActive: (path) => path === '/saints' || path.startsWith('/saints/'),
      icon: (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="6.2" r="3.2" />
          <path d="M6.5 19.5c0-3 2.5-5.2 5.5-5.2s5.5 2.2 5.5 5.2" />
          <path d="M12 9.4v2.6" />
        </svg>
      ),
    },
    {
      href: '/prayers',
      label: 'Prayers',
      isActive: (path) => path === '/prayers',
      icon: (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 4.5h10.5A2.5 2.5 0 0 1 18 7v12.5H7.5A2.5 2.5 0 0 1 5 17V4.5Z" />
          <path d="M5 17a2.5 2.5 0 0 1 2.5-2.5H18" />
          <path d="M11.5 7.2v4.6M9.6 8.9h3.8" />
        </svg>
      ),
    },
    {
      href: '/favourites',
      label: 'Favourites',
      isActive: (path) => path === '/favourites',
      badgeCount: displayCount,
      icon: (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />
        </svg>
      ),
    },
  ];

  return (
    <nav
      aria-label="Main"
      className="fixed bottom-0 left-1/2 z-40 w-full max-w-[480px] -translate-x-1/2 border-t"
      style={{
        background: 'var(--surface)',
        borderColor: 'var(--line)',
        paddingBottom: 'var(--safe-bottom)',
      }}
    >
      <div className="grid grid-cols-4">
        {tabs.map((tab) => {
          const active = tab.isActive(normalized);
          const showBadge = typeof tab.badgeCount === 'number' && tab.badgeCount > 0;

          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className="relative flex min-h-[50px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-semibold leading-tight transition-colors sm:text-xs"
              style={{
                color: active ? 'var(--action-outline)' : 'var(--muted)',
              }}
            >
              <span className="relative inline-flex items-center justify-center">
                {tab.icon}
                {tab.badgeCount !== undefined ? (
                  <b
                    id="fav-badge"
                    hidden={tab.badgeCount === 0}
                    className={
                      showBadge
                        ? 'absolute -right-3 -top-1.5 inline-flex min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold leading-4'
                        : 'hidden'
                    }
                    style={{
                      background: 'var(--action)',
                      color: 'var(--action-ink)',
                    }}
                  >
                    {tab.badgeCount}
                  </b>
                ) : null}
              </span>
              <span className="whitespace-nowrap">{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
