'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { SaintPortrait } from '@/components/reader/SaintPortrait';
import {
  OFFLINE_QUEUE_EVENT,
  applyQueuedMutationsToPack,
  enqueueOfflineMutation,
  listQueuedMutations,
  readOfflinePack,
  type OfflineDailyPrayerRecord,
  type OfflinePackPayload,
  type OfflineSaintNovenaRecord,
  type OfflineSaintPrayerRecord,
  type OfflineSaintRecord,
} from '@/lib/offline/idb';
import { formatFeastLabel, getSaintTeaser, isRubricLine } from '@/lib/saints/format';
import { resolveLocalCalendarParts, selectSaintOfTheDay } from '@/lib/saints/rotation';

export interface OfflineFallbackClientProps {
  initialPathname?: string;
}

type OfflineRouteMatch =
  | { kind: 'index' }
  | { kind: 'saint-story'; saint: OfflineSaintRecord }
  | { kind: 'saint-prayers'; saint: OfflineSaintRecord }
  | { kind: 'saint-prayer'; saint: OfflineSaintRecord; prayer: OfflineSaintPrayerRecord }
  | { kind: 'saint-novena'; saint: OfflineSaintRecord; novena: OfflineSaintNovenaRecord }
  | { kind: 'daily-prayer'; prayer: OfflineDailyPrayerRecord };

function normalizePath(pathname: string): string {
  if (!pathname) return '/';
  const cleaned = pathname.replace(/\/+$/, '');
  return cleaned || '/';
}

function resolveOfflineRoute(pathname: string, pack: OfflinePackPayload): OfflineRouteMatch {
  const normalized = normalizePath(pathname);

  const novenaMatch = /^\/saints\/([^/]+)\/novena$/.exec(normalized);
  if (novenaMatch) {
    const saint = pack.saints.find((item) => item.slug === novenaMatch[1]);
    const novena = saint ? pack.saintNovenas.find((item) => item.saint_id === saint.id) : undefined;
    if (saint && novena) {
      return { kind: 'saint-novena', saint, novena };
    }
  }

  const saintPrayerMatch = /^\/saints\/([^/]+)\/prayers\/([^/]+)$/.exec(normalized);
  if (saintPrayerMatch) {
    const saint = pack.saints.find((item) => item.slug === saintPrayerMatch[1]);
    const prayer = saint
      ? pack.saintPrayers.find(
          (item) => item.saint_id === saint.id && item.slug === saintPrayerMatch[2],
        )
      : undefined;
    if (saint && prayer) {
      return { kind: 'saint-prayer', saint, prayer };
    }
  }

  const saintPrayersMatch = /^\/saints\/([^/]+)\/prayers$/.exec(normalized);
  if (saintPrayersMatch) {
    const saint = pack.saints.find((item) => item.slug === saintPrayersMatch[1]);
    if (saint) {
      return { kind: 'saint-prayers', saint };
    }
  }

  const saintMatch = /^\/saints\/([^/]+)$/.exec(normalized);
  if (saintMatch) {
    const saint = pack.saints.find((item) => item.slug === saintMatch[1]);
    if (saint) {
      return { kind: 'saint-story', saint };
    }
  }

  const dailyPrayerMatch = /^\/prayers\/([^/]+)$/.exec(normalized);
  if (dailyPrayerMatch) {
    const prayer = pack.dailyPrayers.find((item) => item.slug === dailyPrayerMatch[1]);
    if (prayer) {
      return { kind: 'daily-prayer', prayer };
    }
  }

  return { kind: 'index' };
}

function getDailyCategoryLabel(category: OfflineDailyPrayerRecord['category']): string {
  switch (category) {
    case 'morning':
      return 'Morning Prayer';
    case 'evening':
      return 'Evening Prayer';
    case 'devotion':
      return 'Catholic Devotion';
    case 'common':
      return 'Common Prayer';
  }
}

export function OfflineFallbackClient({ initialPathname }: OfflineFallbackClientProps) {
  const [loading, setLoading] = useState(true);
  const [pack, setPack] = useState<OfflinePackPayload | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [isOnline, setIsOnline] = useState(true);
  const [activePath, setActivePath] = useState(() => initialPathname ?? '/');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState(0);

  const loadSnapshot = useCallback(async () => {
    const rawPack = await readOfflinePack();
    if (!rawPack) {
      setPack(null);
      setPendingCount(0);
      setLoading(false);
      return;
    }

    const queued = await listQueuedMutations(rawPack.userId);
    const hydrated = applyQueuedMutationsToPack(rawPack, queued);
    setPack(hydrated);
    setPendingCount(queued.length);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!initialPathname && typeof window !== 'undefined') {
      setActivePath(window.location.pathname);
    }
    if (typeof navigator !== 'undefined') {
      setIsOnline(navigator.onLine !== false);
    }
    void loadSnapshot();
  }, [initialPathname, loadSnapshot]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const handleQueueChanged = () => {
      void loadSnapshot();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener(OFFLINE_QUEUE_EVENT, handleQueueChanged);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener(OFFLINE_QUEUE_EVENT, handleQueueChanged);
    };
  }, [loadSnapshot]);

  async function handleOfflineFavouriteToggle(saint: OfflineSaintRecord) {
    if (!pack) return;
    const isSaved = pack.favouriteSaintIds.includes(saint.id);
    const desiredSaved = !isSaved;
    await enqueueOfflineMutation({
      userId: pack.userId,
      kind: 'favourite',
      saintId: saint.id,
      saintSlug: saint.slug,
      desiredSaved,
    });
    setStatusMessage('Saved offline — will sync when connected.');
    await loadSnapshot();
  }

  async function handleOfflineNovenaDayToggle(
    saint: OfflineSaintRecord,
    dayIndex: number,
    completed: boolean,
  ) {
    if (!pack) return;
    await enqueueOfflineMutation({
      userId: pack.userId,
      kind: 'novena_day',
      saintId: saint.id,
      saintSlug: saint.slug,
      dayIndex,
      completed,
    });
    setStatusMessage('Saved offline — will sync when connected.');
    await loadSnapshot();
  }

  if (loading) {
    return (
      <main className="px-5 py-10">
        <section className="card-surface p-6 text-center space-y-2">
          <p className="eyebrow">SAINTLY</p>
          <h1 className="font-serif-display text-2xl font-medium" style={{ color: 'var(--ink)' }}>
            Checking offline library…
          </h1>
        </section>
      </main>
    );
  }

  if (!pack) {
    return (
      <main className="flex min-h-[100dvh] items-center px-5 py-10">
        <section className="card-surface w-full p-6 text-center space-y-4">
          <p className="eyebrow">SAINTLY</p>
          <h1 className="font-serif-display text-3xl font-semibold" style={{ color: 'var(--ink)' }}>
            You are offline
          </h1>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
            Connect to the internet to sign in and read saint stories, daily prayers, and nine-day novenas.
          </p>
          <div className="flex flex-col gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.location.reload();
                }
              }}
              className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full px-5 text-sm font-semibold transition active:scale-[0.98]"
              style={{ background: 'var(--action)', color: 'var(--action-ink)' }}
            >
              Try again
            </button>
            <Link
              href="/login"
              className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full border px-5 text-sm font-semibold transition active:scale-[0.98]"
              style={{
                background: 'var(--surface-2)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              Sign in
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const routeMatch = resolveOfflineRoute(activePath, pack);
  const favouriteSet = new Set(pack.favouriteSaintIds);

  if (routeMatch.kind === 'daily-prayer') {
    const { prayer } = routeMatch;
    return (
      <main className="px-5 py-5 pb-12 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setActivePath('/')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-xs font-semibold"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            Back to offline library
          </button>
          <span className="text-xs font-semibold" style={{ color: 'var(--gold-ink)' }}>
            Offline
          </span>
        </div>

        <article className="space-y-6">
          <header className="space-y-2 text-center">
            <p className="eyebrow">{getDailyCategoryLabel(prayer.category)}</p>
            <h1 className="font-serif-display text-3xl font-semibold" style={{ color: 'var(--ink)' }}>
              {prayer.title}
            </h1>
            <p className="text-sm" style={{ color: 'var(--muted)' }}>
              {prayer.kind}
            </p>
          </header>

          <div className="prayer-text space-y-4">
            {prayer.text
              .filter((line) => line.trim().length > 0)
              .map((line, index) => (
                <p key={index} className={isRubricLine(line) ? 'rubric' : undefined}>
                  {line}
                </p>
              ))}
          </div>

          {prayer.note?.trim() ? (
            <p
              className="rounded-2xl border px-4 py-3 text-sm leading-relaxed"
              style={{
                background: 'var(--surface)',
                borderColor: 'var(--line)',
                color: 'var(--ink-soft)',
              }}
            >
              {prayer.note.trim()}
            </p>
          ) : null}
        </article>
      </main>
    );
  }

  if (routeMatch.kind === 'saint-prayer') {
    const { saint, prayer } = routeMatch;
    const hasNovena = pack.saintNovenas.some((item) => item.saint_id === saint.id);
    return (
      <main className="px-5 py-5 pb-12 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setActivePath(`/saints/${saint.slug}/prayers`)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-xs font-semibold"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            Back to {saint.name} prayers
          </button>
          <span className="text-xs font-semibold" style={{ color: 'var(--gold-ink)' }}>
            Offline
          </span>
        </div>

        <article className="space-y-6">
          <header className="space-y-2 text-center">
            <p className="eyebrow">{saint.name}</p>
            <h1 className="font-serif-display text-3xl font-semibold" style={{ color: 'var(--ink)' }}>
              {prayer.title}
            </h1>
            <p className="text-sm" style={{ color: 'var(--muted)' }}>
              {prayer.kind}
            </p>
          </header>

          <div className="prayer-text space-y-4">
            {prayer.text
              .filter((line) => line.trim().length > 0)
              .map((line, index) => (
                <p key={index} className={isRubricLine(line) ? 'rubric' : undefined}>
                  {line}
                </p>
              ))}
          </div>

          {prayer.note?.trim() ? (
            <p
              className="rounded-2xl border px-4 py-3 text-sm leading-relaxed"
              style={{
                background: 'var(--surface)',
                borderColor: 'var(--line)',
                color: 'var(--ink-soft)',
              }}
            >
              {prayer.note.trim()}
            </p>
          ) : null}

          {hasNovena ? (
            <button
              type="button"
              onClick={() => setActivePath(`/saints/${saint.slug}/novena`)}
              className="flex min-h-[48px] w-full items-center justify-center rounded-full border px-5 text-sm font-semibold"
              style={{
                background: 'var(--surface)',
                borderColor: 'var(--action-outline)',
                color: 'var(--action-outline)',
              }}
            >
              Pray the nine-day novena
            </button>
          ) : null}
        </article>
      </main>
    );
  }

  if (routeMatch.kind === 'saint-novena') {
    const { saint, novena } = routeMatch;
    const progress = pack.novenaProgress.find((row) => row.saint_id === saint.id);
    const completedDays = Array.from({ length: 9 }, (_, index) =>
      Boolean(progress?.completed_days?.[index]),
    );
    const completedCount = completedDays.filter(Boolean).length;
    const safeDay = Math.max(0, Math.min(8, selectedDay));
    const currentDayEntry = novena.days[safeDay] ?? { theme: `Day ${safeDay + 1}`, text: '' };
    const dayCompleted = Boolean(completedDays[safeDay]);

    return (
      <main className="px-5 py-5 pb-12 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setActivePath(`/saints/${saint.slug}/prayers`)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-xs font-semibold"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            Back to prayers
          </button>
          <span className="text-xs font-semibold" style={{ color: 'var(--gold-ink)' }}>
            Offline · {pendingCount} queued
          </span>
        </div>

        <header className="space-y-2 text-center">
          <p className="eyebrow">Nine days of prayer</p>
          <h1 className="font-serif-display text-3xl font-semibold" style={{ color: 'var(--ink)' }}>
            {novena.title}
          </h1>
          <p className="text-sm font-medium" style={{ color: 'var(--ink-soft)' }}>
            {saint.name}
          </p>
        </header>

        <section className="space-y-2.5" aria-label="Novena days">
          <div className="mx-auto flex max-w-[172px] flex-wrap justify-center gap-2.5 min-[360px]:max-w-[288px]">
            {completedDays.map((done, index) => {
              const isActive = index === safeDay;
              return (
                <button
                  key={index}
                  type="button"
                  onClick={() => setSelectedDay(index)}
                  aria-pressed={isActive}
                  aria-label={`Day ${index + 1}${done ? ', prayed' : ''}`}
                  className="grid h-12 w-12 min-h-[44px] min-w-[44px] shrink-0 place-items-center rounded-full border text-sm font-semibold"
                  style={
                    isActive
                      ? {
                          background: 'var(--action)',
                          borderColor: 'var(--action)',
                          color: 'var(--action-ink)',
                        }
                      : done
                        ? {
                            background: 'var(--gold-soft)',
                            borderColor: 'var(--gold-ui)',
                            color: 'var(--gold-ink)',
                          }
                        : {
                            background: 'var(--surface)',
                            borderColor: 'var(--line)',
                            color: 'var(--muted)',
                          }
                  }
                >
                  {index + 1}
                </button>
              );
            })}
          </div>
          <p className="text-center text-xs font-medium" style={{ color: 'var(--muted)' }}>
            {completedCount} of 9 days prayed
          </p>
        </section>

        {statusMessage ? (
          <div
            role="status"
            aria-live="polite"
            className="rounded-2xl border px-4 py-3 text-xs font-medium"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--line)',
              color: 'var(--ink-soft)',
            }}
          >
            {statusMessage}
          </div>
        ) : null}

        {progress?.intention?.trim() ? (
          <section className="card-surface p-4 space-y-1">
            <p className="eyebrow">Your private intention</p>
            <p className="text-sm italic leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
              &ldquo;{progress.intention.trim()}&rdquo;
            </p>
          </section>
        ) : null}

        <section className="card-surface p-5 space-y-3">
          <p className="eyebrow">
            Day {safeDay + 1} of 9{dayCompleted ? ' · prayed' : ''}
          </p>
          <h2 className="font-serif-display text-2xl font-medium" style={{ color: 'var(--ink)' }}>
            {currentDayEntry.theme}
          </h2>
          <div className="prayer-text space-y-3">
            {currentDayEntry.text
              .split(/\n{2,}/)
              .map((paragraph) => paragraph.trim())
              .filter(Boolean)
              .map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
          </div>
        </section>

        <section className="prayer-text space-y-3">
          {novena.opening
            .map((line) => line.trim())
            .filter(Boolean)
            .map((line, index) => (
              <p key={index} className={isRubricLine(line) ? 'rubric' : undefined}>
                {line}
              </p>
            ))}
          {novena.closing
            .map((line) => line.trim())
            .filter(Boolean)
            .map((line, index) => (
              <p key={`c-${index}`} className={isRubricLine(line) ? 'rubric' : undefined}>
                {line}
              </p>
            ))}
          {novena.invocation.trim() ? <p className="font-medium">{novena.invocation.trim()}</p> : null}
        </section>

        <button
          type="button"
          onClick={() => void handleOfflineNovenaDayToggle(saint, safeDay, !dayCompleted)}
          className="flex min-h-[52px] w-full items-center justify-center rounded-full border px-5 text-sm font-semibold"
          style={
            dayCompleted
              ? {
                  background: 'var(--surface)',
                  borderColor: 'var(--action-outline)',
                  color: 'var(--action-outline)',
                }
              : {
                  background: 'var(--action)',
                  borderColor: 'var(--action)',
                  color: 'var(--action-ink)',
                }
          }
        >
          {dayCompleted ? `Mark day ${safeDay + 1} as not prayed` : `I prayed day ${safeDay + 1}`}
        </button>
      </main>
    );
  }

  if (routeMatch.kind === 'saint-prayers') {
    const { saint } = routeMatch;
    const prayers = pack.saintPrayers
      .filter((item) => item.saint_id === saint.id)
      .sort((a, b) => a.sort_order - b.sort_order || a.slug.localeCompare(b.slug));
    const novena = pack.saintNovenas.find((item) => item.saint_id === saint.id) ?? null;

    return (
      <main className="px-5 py-5 pb-12 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setActivePath(`/saints/${saint.slug}`)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-xs font-semibold"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            Back to {saint.name}
          </button>
          <span className="text-xs font-semibold" style={{ color: 'var(--gold-ink)' }}>
            Offline
          </span>
        </div>

        <header className="space-y-1">
          <p className="eyebrow">Prayers &amp; Novenas</p>
          <h1 className="font-serif-display text-3xl font-semibold" style={{ color: 'var(--ink)' }}>
            {saint.name}
          </h1>
        </header>

        {prayers.length > 0 ? (
          <ul className="space-y-2.5">
            {prayers.map((prayer) => (
              <li key={prayer.id}>
                <button
                  type="button"
                  onClick={() => setActivePath(`/saints/${saint.slug}/prayers/${prayer.slug}`)}
                  className="card-surface flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3 text-left"
                >
                  <div className="min-w-0">
                    <p className="eyebrow">{prayer.kind}</p>
                    <p className="font-serif-display truncate text-lg font-medium" style={{ color: 'var(--ink)' }}>
                      {prayer.title}
                    </p>
                  </div>
                  <span aria-hidden="true" style={{ color: 'var(--muted)' }}>
                    →
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        {novena ? (
          <button
            type="button"
            onClick={() => setActivePath(`/saints/${saint.slug}/novena`)}
            className="card-surface block w-full p-4 text-left space-y-2"
          >
            <p className="eyebrow">9-Day Novena</p>
            <p className="font-serif-display text-lg font-semibold" style={{ color: 'var(--ink)' }}>
              {novena.title}
            </p>
          </button>
        ) : null}
      </main>
    );
  }

  if (routeMatch.kind === 'saint-story') {
    const { saint } = routeMatch;
    const isSaved = favouriteSet.has(saint.id);
    const saintPrayers = pack.saintPrayers.filter((item) => item.saint_id === saint.id);
    const saintNovena = pack.saintNovenas.find((item) => item.saint_id === saint.id);
    const hasPrayersOrNovena = saintPrayers.length > 0 || Boolean(saintNovena);
    const feastLabel = formatFeastLabel(saint.feast_month, saint.feast_day);
    const backgroundParagraphs = saint.background
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    const lifeParagraphs = saint.life.map((p) => p.trim()).filter(Boolean);

    return (
      <main className="pb-12 space-y-6">
        <div className="relative">
          <SaintPortrait
            name={saint.name}
            portraitPath={saint.portrait_path}
            portraitAlt={saint.portrait_alt}
            portraitPosX={saint.portrait_pos_x}
            portraitPosY={saint.portrait_pos_y}
            tintPrimary={saint.tint_primary}
            tintSecondary={saint.tint_secondary}
            priority
            className="h-[280px] w-full"
            monogramClassName="text-7xl"
          />

          <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4">
            <button
              type="button"
              onClick={() => setActivePath('/')}
              className="inline-flex min-h-[44px] items-center rounded-full px-4 text-xs font-semibold"
              style={{
                background: 'var(--royal)',
                color: 'var(--royal-ink)',
              }}
            >
              Offline Library
            </button>

            <button
              type="button"
              onClick={() => void handleOfflineFavouriteToggle(saint)}
              aria-pressed={isSaved}
              aria-label={isSaved ? `Remove ${saint.name} from favourites` : `Save ${saint.name} to favourites`}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full px-4 text-xs font-semibold"
              style={{
                background: isSaved ? 'var(--gold-soft)' : 'var(--royal)',
                color: isSaved ? 'var(--gold-ink)' : 'var(--royal-ink)',
              }}
            >
              {isSaved ? 'Saved' : 'Save'}
            </button>
          </div>
        </div>

        <div className="px-5 space-y-5">
          {statusMessage ? (
            <div
              role="status"
              aria-live="polite"
              className="rounded-2xl border px-4 py-2.5 text-xs font-medium"
              style={{
                background: 'var(--surface)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              {statusMessage}
            </div>
          ) : null}

          <header className="space-y-1.5">
            <p className="eyebrow">
              {saint.rank ? `${saint.rank} · ${feastLabel}` : feastLabel}
            </p>
            <h1 className="font-serif-display text-3xl font-semibold" style={{ color: 'var(--ink)' }}>
              {saint.name}
            </h1>
            {saint.subtitle ? (
              <p className="text-sm" style={{ color: 'var(--ink-soft)' }}>
                {saint.subtitle}
              </p>
            ) : null}
          </header>

          {backgroundParagraphs.length > 0 ? (
            <section className="space-y-2">
              <h2 className="font-serif-display text-2xl font-medium" style={{ color: 'var(--ink)' }}>
                Who was {saint.name}?
              </h2>
              <div className="prose space-y-3">
                {backgroundParagraphs.map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </div>
            </section>
          ) : null}

          {lifeParagraphs.length > 0 ? (
            <section className="space-y-2">
              <h2 className="font-serif-display text-2xl font-medium" style={{ color: 'var(--ink)' }}>
                Their life
              </h2>
              <div className="prose space-y-3">
                {lifeParagraphs.map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </div>
            </section>
          ) : null}

          {saint.message_quote ? (
            <figure
              className="rounded-[var(--radius)] p-5 space-y-2"
              style={{ background: 'var(--royal)', color: 'var(--royal-ink)' }}
            >
              <p className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--gold)' }}>
                A word to carry
              </p>
              <blockquote className="font-serif-display text-xl italic leading-snug">
                &ldquo;{saint.message_quote}&rdquo;
              </blockquote>
              {saint.message_source ? (
                <figcaption className="text-xs" style={{ color: 'var(--gold)' }}>
                  {saint.message_source}
                </figcaption>
              ) : null}
            </figure>
          ) : null}

          {hasPrayersOrNovena ? (
            <button
              type="button"
              onClick={() => setActivePath(`/saints/${saint.slug}/prayers`)}
              className="flex min-h-[48px] w-full items-center justify-center rounded-full px-5 text-sm font-semibold"
              style={{ background: 'var(--action)', color: 'var(--action-ink)' }}
            >
              Prayers and novenas
            </button>
          ) : null}
        </div>
      </main>
    );
  }

  const localNow = resolveLocalCalendarParts();
  const todaySelection = selectSaintOfTheDay(pack.saints, {
    year: localNow.year,
    month: localNow.month,
    day: localNow.day,
  });
  const todaySaint = todaySelection?.saint ?? null;
  const favouriteSaints = pack.saints.filter((saint) => favouriteSet.has(saint.id));

  return (
    <main className="px-5 py-5 pb-12 space-y-6">
      <header className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <p className="eyebrow">Offline Reading Library</p>
          {isOnline ? (
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.location.reload();
                }
              }}
              className="inline-flex min-h-[44px] items-center rounded-full px-4 text-xs font-semibold"
              style={{ background: 'var(--action)', color: 'var(--action-ink)' }}
            >
              Back online · Reload
            </button>
          ) : (
            <span className="text-xs font-semibold" style={{ color: 'var(--gold-ink)' }}>
              {pendingCount > 0 ? `${pendingCount} queued` : 'Cached snapshot'}
            </span>
          )}
        </div>
        <h1 className="font-serif-display text-3xl font-semibold" style={{ color: 'var(--ink)' }}>
          SAINTLY
        </h1>
        <p className="text-xs" style={{ color: 'var(--muted)' }}>
          Saved saint stories, daily prayers, and novenas remain readable offline.
        </p>
      </header>

      {statusMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border px-4 py-2.5 text-xs font-medium"
          style={{
            background: 'var(--surface)',
            borderColor: 'var(--line)',
            color: 'var(--ink)',
          }}
        >
          {statusMessage}
        </div>
      ) : null}

      {todaySaint ? (
        <section className="space-y-2.5" aria-label="Today's saint">
          <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
            {todaySelection?.isFeast ? 'Feast day today' : 'Saint of the Day'}
          </h2>
          <button
            type="button"
            onClick={() => setActivePath(`/saints/${todaySaint.slug}`)}
            className="card-surface block w-full p-4 text-left space-y-1.5"
          >
            <p className="eyebrow">{formatFeastLabel(todaySaint.feast_month, todaySaint.feast_day)}</p>
            <p className="font-serif-display text-2xl font-semibold" style={{ color: 'var(--ink)' }}>
              {todaySaint.name}
            </p>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
              {getSaintTeaser(todaySaint.teaser, todaySaint.background)}
            </p>
          </button>
        </section>
      ) : null}

      {favouriteSaints.length > 0 ? (
        <section className="space-y-2.5" aria-label="Favourites">
          <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
            Favourites
          </h2>
          <ul className="space-y-2">
            {favouriteSaints.map((saint) => (
              <li key={saint.id} className="card-surface flex items-center justify-between gap-3 p-3">
                <button
                  type="button"
                  onClick={() => setActivePath(`/saints/${saint.slug}`)}
                  className="min-w-0 flex-1 text-left min-h-[44px]"
                >
                  <p className="font-serif-display truncate text-lg font-medium" style={{ color: 'var(--ink)' }}>
                    {saint.name}
                  </p>
                  <p className="text-xs" style={{ color: 'var(--muted)' }}>
                    {formatFeastLabel(saint.feast_month, saint.feast_day)}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => void handleOfflineFavouriteToggle(saint)}
                  aria-label={`Remove ${saint.name} from favourites`}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border px-3 text-xs font-semibold"
                  style={{
                    background: 'var(--gold-soft)',
                    borderColor: 'var(--gold-ui)',
                    color: 'var(--gold-ink)',
                  }}
                >
                  Saved
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {pack.saints.length > 0 ? (
        <section className="space-y-2.5" aria-label="Saints Library">
          <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
            Saints Library
          </h2>
          <ul className="space-y-2">
            {pack.saints.map((saint) => (
              <li key={saint.id}>
                <button
                  type="button"
                  onClick={() => setActivePath(`/saints/${saint.slug}`)}
                  className="card-surface flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left"
                >
                  <div className="min-w-0">
                    <p className="font-serif-display truncate text-lg font-medium" style={{ color: 'var(--ink)' }}>
                      {saint.name}
                    </p>
                    <p className="text-xs" style={{ color: 'var(--muted)' }}>
                      {formatFeastLabel(saint.feast_month, saint.feast_day)}
                    </p>
                  </div>
                  <span aria-hidden="true" style={{ color: 'var(--muted)' }}>
                    →
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {pack.dailyPrayers.length > 0 ? (
        <section className="space-y-2.5" aria-label="Daily Prayers">
          <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
            Daily Prayers
          </h2>
          <ul className="space-y-2">
            {pack.dailyPrayers.map((prayer) => (
              <li key={prayer.id}>
                <button
                  type="button"
                  onClick={() => setActivePath(`/prayers/${prayer.slug}`)}
                  className="card-surface flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left"
                >
                  <div className="min-w-0">
                    <p className="eyebrow">{getDailyCategoryLabel(prayer.category)}</p>
                    <p className="font-serif-display truncate text-lg font-medium" style={{ color: 'var(--ink)' }}>
                      {prayer.title}
                    </p>
                  </div>
                  <span aria-hidden="true" style={{ color: 'var(--muted)' }}>
                    →
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
