'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { toggleSaintFavouriteAction } from '@/app/(reader)/saints/actions';
import { useOfflineSyncContext } from '@/components/reader/OfflineSyncProvider';
import { QuoteCardModal } from '@/components/reader/QuoteCardModal';
import { SaintPortrait } from '@/components/reader/SaintPortrait';
import { enqueueOfflineMutation } from '@/lib/offline/idb';
import { dispatchFavouriteDelta } from '@/lib/saints/favourite-events';
import { formatFeastLabel } from '@/lib/saints/format';
import type { SaintDetailData } from '@/lib/saints/queries';

export interface SaintDetailViewProps {
  detail: SaintDetailData;
  activeTab: 'story' | 'prayers';
}

function isSafeHttpsUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function SaintDetailView({ detail, activeTab }: SaintDetailViewProps) {
  const { userId } = useOfflineSyncContext();
  const { saint, prayers, novena, completedDays, commonPrayers } = detail;
  const hasPrayersOrNovena = prayers.length > 0 || Boolean(novena);

  const messageQuote = saint.message_quote?.trim() || null;
  const messageSource = saint.message_source?.trim() || null;

  const [currentTab, setCurrentTab] = useState<'story' | 'prayers'>(activeTab);
  const [saved, setSaved] = useState(detail.isFavourite);
  const [savingFav, setSavingFav] = useState(false);
  const [quoteModalOpen, setQuoteModalOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setCurrentTab(activeTab);
  }, [activeTab]);

  useEffect(() => {
    if (!hasPrayersOrNovena) return;
    function handlePopState() {
      setCurrentTab(window.location.pathname.endsWith('/prayers') ? 'prayers' : 'story');
    }
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [hasPrayersOrNovena]);

  useEffect(() => {
    setSaved(detail.isFavourite);
  }, [detail.isFavourite]);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current) {
        clearTimeout(statusTimerRef.current);
      }
    };
  }, []);

  function announceStatus(message: string) {
    setStatusMessage(message);
    if (statusTimerRef.current) {
      clearTimeout(statusTimerRef.current);
    }
    statusTimerRef.current = setTimeout(() => {
      setStatusMessage(null);
    }, 3000);
  }

  function handleTabLinkClick(
    event: MouseEvent<HTMLAnchorElement>,
    nextTab: 'story' | 'prayers',
    targetHref: string,
  ) {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.defaultPrevented
    ) {
      return;
    }
    event.preventDefault();
    setCurrentTab(nextTab);
    if (typeof window !== 'undefined') {
      window.history.replaceState(window.history.state, '', targetHref);
    }
  }

  async function handleToggleFavourite() {
    if (savingFav) return;
    const nextSaved = !saved;
    const optimisticDelta: 1 | -1 = nextSaved ? 1 : -1;
    const rollbackDelta: 1 | -1 = nextSaved ? -1 : 1;
    const isOfflineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
    setSaved(nextSaved);
    dispatchFavouriteDelta(optimisticDelta);
    setSavingFav(true);

    if (isOfflineNow && userId) {
      try {
        await enqueueOfflineMutation({
          userId,
          kind: 'favourite',
          saintId: saint.id,
          saintSlug: saint.slug,
          desiredSaved: nextSaved,
        });
        announceStatus('Saved offline — will sync when connected.');
      } catch {
        setSaved(!nextSaved);
        dispatchFavouriteDelta(rollbackDelta);
        announceStatus('Could not update favourites. Please try again.');
      } finally {
        setSavingFav(false);
      }
      return;
    }

    try {
      const result = await toggleSaintFavouriteAction({
        saintId: saint.id,
        saintSlug: saint.slug,
      });

      if (!result.ok) {
        setSaved(!nextSaved);
        dispatchFavouriteDelta(rollbackDelta);
        announceStatus(result.error);
        return;
      }

      setSaved(result.saved);
      if (result.saved !== nextSaved) {
        dispatchFavouriteDelta(rollbackDelta);
      }
      announceStatus(result.saved ? 'Saved to Favourites' : 'Removed from Favourites');
    } catch (error) {
      if (
        userId &&
        ((typeof navigator !== 'undefined' && navigator.onLine === false) ||
          error instanceof TypeError)
      ) {
        try {
          await enqueueOfflineMutation({
            userId,
            kind: 'favourite',
            saintId: saint.id,
            saintSlug: saint.slug,
            desiredSaved: nextSaved,
          });
          announceStatus('Saved offline — will sync when connected.');
          return;
        } catch {
          // Fall through to rollback.
        }
      }
      setSaved(!nextSaved);
      dispatchFavouriteDelta(rollbackDelta);
      announceStatus('Could not update favourites. Please try again.');
    } finally {
      setSavingFav(false);
    }
  }

  async function handleShare() {
    const shareUrl =
      typeof window !== 'undefined' ? window.location.href : `/saints/${saint.slug}`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${saint.name} · SAINTLY`,
          text: saint.subtitle ?? `Read the story and prayers of ${saint.name} on SAINTLY.`,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }

    if (messageQuote) {
      setQuoteModalOpen(true);
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        announceStatus('Link copied to clipboard');
        return;
      } catch {
        announceStatus('Could not copy link');
        return;
      }
    }

    announceStatus('Share this link from your browser address bar');
  }

  const feastLabel = formatFeastLabel(saint.feast_month, saint.feast_day);
  const rankFeastChip = saint.rank?.trim() ? `${saint.rank.trim()} · ${feastLabel}` : feastLabel;
  const livedText = saint.lived?.trim() || null;
  const honoursText = saint.honours?.trim() || null;
  const patronageItems = saint.patron_of.map((item) => item.trim()).filter(Boolean);

  const backgroundParagraphs = saint.background
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const lifeParagraphs = saint.life.map((p) => p.trim()).filter(Boolean);
  const messageReflection = saint.message_text?.trim() || null;
  const portraitCredit = saint.portrait_credit?.trim() || null;
  const safeSourceUrl = isSafeHttpsUrl(saint.source_url);

  const completedCount = completedDays.filter(Boolean).length;

  return (
    <>
      <main className="pb-[calc(var(--tabbar-h)+32px+var(--safe-bottom))]">
      {/* Detail Hero */}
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
          className="h-[min(56dvh,440px)] w-full"
          monogramClassName="text-8xl"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(8, 24, 48, 0.56) 0%, rgba(8, 24, 48, 0.08) 38%, rgba(8, 24, 48, 0.45) 100%)',
            }}
          />
        </SaintPortrait>

        <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between p-4">
          <Link
            href="/saints"
            aria-label="Back to Saints Library"
            className="grid h-11 w-11 place-items-center rounded-full backdrop-blur-md transition active:scale-[0.96]"
            style={{
              background: 'rgba(8, 24, 48, 0.68)',
              color: '#ffffff',
              border: '1px solid rgba(255, 255, 255, 0.18)',
            }}
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m15 18-6-6 6-6" />
            </svg>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleShare}
              aria-label={`Share ${saint.name}`}
              className="grid h-11 w-11 place-items-center rounded-full backdrop-blur-md transition active:scale-[0.96]"
              style={{
                background: 'rgba(8, 24, 48, 0.68)',
                color: '#ffffff',
                border: '1px solid rgba(255, 255, 255, 0.18)',
              }}
            >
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
                <path d="M12 3v12" />
                <path d="m7 8 5-5 5 5" />
                <path d="M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
              </svg>
            </button>

            <button
              type="button"
              onClick={handleToggleFavourite}
              disabled={savingFav}
              aria-pressed={saved}
              aria-label={saved ? `Remove ${saint.name} from favourites` : `Save ${saint.name} to favourites`}
              className="grid h-11 w-11 place-items-center rounded-full backdrop-blur-md transition active:scale-[0.96]"
              style={{
                background: 'rgba(8, 24, 48, 0.68)',
                color: saved ? '#e5bc62' : '#ffffff',
                border: '1px solid rgba(255, 255, 255, 0.18)',
              }}
            >
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill={saved ? 'currentColor' : 'none'}
                stroke="currentColor"
                strokeWidth={1.9}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Content Sheet */}
      <div
        className="relative z-10 -mt-5 rounded-t-[24px] px-5 pt-6 space-y-6"
        style={{ background: 'var(--bg)' }}
      >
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

        {/* Sheet Header */}
        <header className="space-y-2.5">
          <span
            className="inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold tracking-wide"
            style={{
              background: 'var(--gold-soft)',
              color: 'var(--gold-ink)',
            }}
          >
            {rankFeastChip}
          </span>

          <h1
            className="font-serif-display text-3xl font-semibold leading-tight"
            style={{ color: 'var(--ink)' }}
          >
            {saint.name}
          </h1>

          {saint.subtitle?.trim() ? (
            <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
              {saint.subtitle.trim()}
            </p>
          ) : null}
        </header>

        {/* Facts Card */}
        <dl
          className="card-surface divide-y px-4"
          style={{ borderColor: 'var(--line)' }}
        >
          <div className="flex items-baseline justify-between gap-4 py-3" style={{ borderColor: 'var(--line)' }}>
            <dt className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
              Feast day
            </dt>
            <dd className="text-right text-sm font-medium" style={{ color: 'var(--ink)' }}>
              {feastLabel}
            </dd>
          </div>

          {livedText ? (
            <div className="flex items-baseline justify-between gap-4 py-3" style={{ borderColor: 'var(--line)' }}>
              <dt className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                Lived
              </dt>
              <dd className="text-right text-sm font-medium" style={{ color: 'var(--ink)' }}>
                {livedText}
              </dd>
            </div>
          ) : null}

          {honoursText ? (
            <div className="flex items-baseline justify-between gap-4 py-3" style={{ borderColor: 'var(--line)' }}>
              <dt className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                Honours
              </dt>
              <dd className="text-right text-sm font-medium" style={{ color: 'var(--ink)' }}>
                {honoursText}
              </dd>
            </div>
          ) : null}

          {patronageItems.length > 0 ? (
            <div className="flex items-baseline justify-between gap-4 py-3" style={{ borderColor: 'var(--line)' }}>
              <dt className="shrink-0 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                Patron of
              </dt>
              <dd className="text-right text-sm font-medium" style={{ color: 'var(--ink)' }}>
                {patronageItems.join(', ')}
              </dd>
            </div>
          ) : null}
        </dl>

        {/* Conditional Segmented Switch */}
        {hasPrayersOrNovena ? (
          <nav
            role="tablist"
            aria-label="Saint sections"
            className="grid grid-cols-2 gap-1.5 rounded-2xl p-1"
            style={{ background: 'var(--surface-2)' }}
          >
            <Link
              href={`/saints/${saint.slug}`}
              replace
              onClick={(event) => handleTabLinkClick(event, 'story', `/saints/${saint.slug}`)}
              role="tab"
              aria-selected={currentTab === 'story'}
              className="flex min-h-[44px] items-center justify-center rounded-xl px-3 text-sm font-semibold transition"
              style={
                currentTab === 'story'
                  ? {
                      background: 'var(--action)',
                      color: 'var(--action-ink)',
                    }
                  : {
                      color: 'var(--muted)',
                    }
              }
            >
              Story
            </Link>

            <Link
              href={`/saints/${saint.slug}/prayers`}
              replace
              onClick={(event) =>
                handleTabLinkClick(event, 'prayers', `/saints/${saint.slug}/prayers`)
              }
              role="tab"
              aria-selected={currentTab === 'prayers'}
              className="flex min-h-[44px] items-center justify-center rounded-xl px-3 text-sm font-semibold transition"
              style={
                currentTab === 'prayers'
                  ? {
                      background: 'var(--action)',
                      color: 'var(--action-ink)',
                    }
                  : {
                      color: 'var(--muted)',
                    }
              }
            >
              Prayers &amp; Novenas
            </Link>
          </nav>
        ) : null}

        {/* Story Panel */}
        {currentTab === 'story' ? (
          <div className="space-y-6">
            <article className="space-y-6">
              {backgroundParagraphs.length > 0 ? (
                <section className="space-y-3">
                  <h2 className="font-serif-display text-2xl font-medium" style={{ color: 'var(--ink)' }}>
                    Who was {saint.name}?
                  </h2>
                  <div className="prose space-y-4">
                    {backgroundParagraphs.map((paragraph, index) => (
                      <p key={index}>{paragraph}</p>
                    ))}
                  </div>
                </section>
              ) : null}

              {lifeParagraphs.length > 0 ? (
                <section className="space-y-3">
                  <h2 className="font-serif-display text-2xl font-medium" style={{ color: 'var(--ink)' }}>
                    Their life
                  </h2>
                  <div className="prose space-y-4">
                    {lifeParagraphs.map((paragraph, index) => (
                      <p key={index}>{paragraph}</p>
                    ))}
                  </div>
                </section>
              ) : null}
            </article>

            {messageQuote ? (
              <figure
                className="rounded-[var(--radius)] p-6 space-y-3 shadow-[var(--shadow-sm)]"
                style={{
                  background: 'var(--royal)',
                  color: 'var(--royal-ink)',
                }}
              >
                <p
                  className="text-[11.5px] font-bold uppercase tracking-[0.14em]"
                  style={{ color: '#e5bc62' }}
                >
                  A word to carry
                </p>
                <blockquote
                  className="font-serif-display text-2xl italic leading-snug"
                  style={{ color: '#ffffff' }}
                >
                  &ldquo;{messageQuote}&rdquo;
                </blockquote>
                {messageSource ? (
                  <figcaption className="text-xs font-semibold" style={{ color: '#e5bc62' }}>
                    {messageSource}
                  </figcaption>
                ) : null}
                {messageReflection ? (
                  <p className="pt-1 text-sm leading-relaxed" style={{ color: '#e8eef7' }}>
                    {messageReflection}
                  </p>
                ) : null}
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setQuoteModalOpen(true)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition active:scale-[0.98]"
                    style={{
                      background: 'rgba(255, 255, 255, 0.1)',
                      borderColor: 'rgba(229, 188, 98, 0.55)',
                      color: '#ffffff',
                    }}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="h-4 w-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.9}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ color: '#e5bc62' }}
                      aria-hidden="true"
                    >
                      <rect x="3" y="3" width="18" height="18" rx="3" />
                      <path d="M8 10h8" />
                      <path d="M8 14h5" />
                    </svg>
                    Share quote card
                  </button>
                </div>
              </figure>
            ) : null}

            {/* After-Read Card */}
            <section
              className="card-surface p-5 space-y-3"
              aria-label="After reading"
            >
              <button
                type="button"
                onClick={handleToggleFavourite}
                disabled={savingFav}
                aria-pressed={saved}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border px-4 text-sm font-semibold transition active:scale-[0.98]"
                style={
                  saved
                    ? {
                        background: 'var(--gold-soft)',
                        borderColor: 'var(--line)',
                        color: 'var(--gold-ink)',
                      }
                    : {
                        background: 'var(--surface-2)',
                        borderColor: 'var(--line)',
                        color: 'var(--ink)',
                      }
                }
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill={saved ? 'currentColor' : 'none'}
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ color: saved ? 'var(--gold-ui)' : 'currentColor' }}
                  aria-hidden="true"
                >
                  <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />
                </svg>
                {saved ? 'Saved to Favourites' : 'Save to Favourites'}
              </button>

              {hasPrayersOrNovena ? (
                <Link
                  href={`/saints/${saint.slug}/prayers`}
                  onClick={(event) =>
                    handleTabLinkClick(event, 'prayers', `/saints/${saint.slug}/prayers`)
                  }
                  className="flex min-h-[44px] w-full items-center justify-center rounded-full px-4 text-sm font-semibold transition active:scale-[0.98]"
                  style={{
                    background: 'var(--action)',
                    color: 'var(--action-ink)',
                  }}
                >
                  Prayers and novenas
                </Link>
              ) : null}
            </section>

            {portraitCredit || safeSourceUrl ? (
              <footer className="space-y-1 border-t pt-4 text-xs" style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}>
                {portraitCredit ? <p>Portrait: {portraitCredit}</p> : null}
                {safeSourceUrl ? (
                  <p>
                    <a
                      href={safeSourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center font-medium underline underline-offset-4"
                      style={{ color: 'var(--action-outline)' }}
                    >
                      Biographical source
                    </a>
                  </p>
                ) : null}
              </footer>
            ) : null}
          </div>
        ) : (
          /* Prayers & Novenas Panel */
          <div className="space-y-6">
            {prayers.length > 0 ? (
              <section className="space-y-3" aria-label="Prayers">
                <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
                  Prayers
                </h2>
                <ul className="space-y-2.5">
                  {prayers.map((prayer) => (
                    <li key={prayer.id}>
                      <Link
                        href={`/saints/${saint.slug}/prayers/${prayer.slug}`}
                        className="card-surface flex min-h-[64px] items-center justify-between gap-3 px-4 py-3.5 transition active:scale-[0.99]"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="eyebrow">{prayer.kind}</p>
                          <h3
                            className="font-serif-display truncate text-lg font-medium"
                            style={{ color: 'var(--ink)' }}
                          >
                            {prayer.title}
                          </h3>
                          {prayer.note ? (
                            <p className="truncate text-xs" style={{ color: 'var(--muted)' }}>
                              {prayer.note}
                            </p>
                          ) : null}
                        </div>
                        <svg
                          viewBox="0 0 24 24"
                          className="h-5 w-5 shrink-0"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={1.9}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          style={{ color: 'var(--muted)' }}
                          aria-hidden="true"
                        >
                          <path d="M9 5l7 7-7 7" />
                        </svg>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {novena ? (
              <section className="space-y-3" aria-label="Novena">
                <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
                  Novena
                </h2>
                <Link
                  href={`/saints/${saint.slug}/novena`}
                  className="card-surface block p-4 space-y-3 transition active:scale-[0.99]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <p className="eyebrow">9-Day Novena</p>
                      <h3
                        className="font-serif-display text-lg font-semibold leading-snug"
                        style={{ color: 'var(--ink)' }}
                      >
                        {novena.title}
                      </h3>
                      {novena.when_prayed ? (
                        <p className="text-xs" style={{ color: 'var(--muted)' }}>
                          {novena.when_prayed}
                        </p>
                      ) : null}
                    </div>

                    <svg
                      viewBox="0 0 24 24"
                      className="h-5 w-5 shrink-0"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.9}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ color: 'var(--muted)' }}
                      aria-hidden="true"
                    >
                      <path d="M9 5l7 7-7 7" />
                    </svg>
                  </div>

                  <div
                    className="grid grid-cols-9 gap-1.5"
                    role="img"
                    aria-label={`${completedCount} of 9 days prayed`}
                  >
                    {Array.from({ length: 9 }, (_, index) => (
                      <span
                        key={index}
                        className="h-2 rounded-full"
                        style={{
                          background: completedDays[index] ? 'var(--gold-ui)' : 'var(--surface-2)',
                        }}
                      />
                    ))}
                  </div>

                  <p className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                    {completedCount} of 9 days prayed
                  </p>
                </Link>
              </section>
            ) : null}

            {commonPrayers.length > 0 ? (
              <section className="space-y-3" aria-label="Common prayers">
                <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
                  Common prayers
                </h2>
                <ul className="space-y-2.5">
                  {commonPrayers.map((commonPrayer) => (
                    <li key={commonPrayer.id}>
                      <Link
                        href={`/prayers/${commonPrayer.slug}`}
                        className="card-surface flex min-h-[60px] items-center justify-between gap-3 px-4 py-3 transition active:scale-[0.99]"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="eyebrow">{commonPrayer.kind}</p>
                          <h3
                            className="font-serif-display truncate text-lg font-medium"
                            style={{ color: 'var(--ink)' }}
                          >
                            {commonPrayer.title}
                          </h3>
                          {commonPrayer.note ? (
                            <p className="truncate text-xs" style={{ color: 'var(--muted)' }}>
                              {commonPrayer.note}
                            </p>
                          ) : null}
                        </div>
                        <svg
                          viewBox="0 0 24 24"
                          className="h-5 w-5 shrink-0"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={1.9}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          style={{ color: 'var(--muted)' }}
                          aria-hidden="true"
                        >
                          <path d="M9 5l7 7-7 7" />
                        </svg>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        )}
      </div>
      </main>

      {messageQuote ? (
        <QuoteCardModal
          open={quoteModalOpen}
          onClose={() => setQuoteModalOpen(false)}
          saintName={saint.name}
          saintSlug={saint.slug}
          quote={messageQuote}
          source={messageSource}
        />
      ) : null}
    </>
  );
}
