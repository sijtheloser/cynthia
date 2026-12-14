'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useOfflineSyncContext } from '@/components/reader/OfflineSyncProvider';
import { SaintPortrait } from '@/components/reader/SaintPortrait';
import { enqueueOfflineMutation } from '@/lib/offline/idb';
import { formatCountdownLabel } from '@/lib/saints/catalog-helpers';
import { dispatchFavouriteDelta } from '@/lib/saints/favourite-events';
import { formatFeastLabel, getSaintTeaser } from '@/lib/saints/format';
import type { FavouriteSaintItem } from '@/lib/saints/novena-queries';
import { toggleFavouriteAction } from '@/lib/saints/user-actions';

export interface FavouriteButtonProps {
  saintId: string;
  saintSlug: string;
  saintName: string;
  initialSaved?: boolean;
  variant?: 'icon' | 'button';
  className?: string;
  onSavedChange?: (saved: boolean) => void;
}

export function FavouriteButton({
  saintId,
  saintSlug,
  saintName,
  initialSaved = false,
  variant = 'icon',
  className = '',
  onSavedChange,
}: FavouriteButtonProps) {
  const { userId } = useOfflineSyncContext();
  const [saved, setSaved] = useState(initialSaved);
  const [pending, setPending] = useState(false);
  const [offlineMessage, setOfflineMessage] = useState<string | null>(null);

  useEffect(() => {
    setSaved(initialSaved);
  }, [initialSaved]);

  async function handleToggle() {
    if (pending) return;

    const nextSaved = !saved;
    const optimisticDelta: 1 | -1 = nextSaved ? 1 : -1;
    const rollbackDelta: 1 | -1 = nextSaved ? -1 : 1;
    const isOfflineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
    setSaved(nextSaved);
    dispatchFavouriteDelta(optimisticDelta);
    setOfflineMessage(null);
    setPending(true);

    if (isOfflineNow && userId) {
      try {
        await enqueueOfflineMutation({
          userId,
          kind: 'favourite',
          saintId,
          saintSlug,
          desiredSaved: nextSaved,
        });
        setOfflineMessage('Saved offline — will sync when connected.');
        onSavedChange?.(nextSaved);
      } catch {
        setSaved(!nextSaved);
        dispatchFavouriteDelta(rollbackDelta);
      } finally {
        setPending(false);
      }
      return;
    }

    try {
      const result = await toggleFavouriteAction({ saintId, saintSlug });
      if (!result.ok) {
        setSaved(!nextSaved);
        dispatchFavouriteDelta(rollbackDelta);
        return;
      }

      setSaved(result.saved);
      if (result.saved !== nextSaved) {
        dispatchFavouriteDelta(rollbackDelta);
      }
      onSavedChange?.(result.saved);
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
            saintId,
            saintSlug,
            desiredSaved: nextSaved,
          });
          setOfflineMessage('Saved offline — will sync when connected.');
          onSavedChange?.(nextSaved);
          return;
        } catch {
          // Fall through to rollback.
        }
      }
      setSaved(!nextSaved);
      dispatchFavouriteDelta(rollbackDelta);
    } finally {
      setPending(false);
    }
  }

  const label = saved
    ? `Remove ${saintName} from favourites`
    : `Save ${saintName} to favourites`;

  if (variant === 'button') {
    return (
      <>
        <button
          type="button"
          onClick={() => void handleToggle()}
          disabled={pending}
          aria-pressed={saved}
          aria-label={label}
          className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-full border px-4 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-60 ${className}`}
          style={
            saved
              ? {
                  background: 'var(--gold-soft)',
                  borderColor: 'var(--gold-ui)',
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
            className="h-4 w-4 shrink-0"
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
          <span>{saved ? 'Saved to Favourites' : 'Save to Favourites'}</span>
        </button>
        {offlineMessage ? (
          <span role="status" className="sr-only">
            {offlineMessage}
          </span>
        ) : null}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void handleToggle()}
        disabled={pending}
        aria-pressed={saved}
        aria-label={label}
        className={`grid h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 place-items-center rounded-full border transition active:scale-[0.96] disabled:opacity-60 ${className}`}
        style={
          saved
            ? {
                background: 'var(--gold-soft)',
                borderColor: 'var(--gold-ui)',
                color: 'var(--gold-ui)',
              }
            : {
                background: 'var(--surface-2)',
                borderColor: 'var(--line)',
                color: 'var(--muted)',
              }
        }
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
      {offlineMessage ? (
        <span role="status" className="sr-only">
          {offlineMessage}
        </span>
      ) : null}
    </>
  );
}

export interface FavouriteSaintCardProps {
  item: FavouriteSaintItem;
}

export function FavouriteSaintCard({ item }: FavouriteSaintCardProps) {
  const { saint, daysUntil, hasPrayersOrNovena } = item;
  const feastLabel = formatFeastLabel(saint.feast_month, saint.feast_day);
  const teaser = getSaintTeaser(saint.teaser, saint.subtitle, 120);

  return (
    <li className="card-surface p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <Link
          href={`/saints/${saint.slug}`}
          prefetch={false}
          className="flex min-w-0 flex-1 items-start gap-3.5"
        >
          <SaintPortrait
            name={saint.name}
            portraitPath={saint.portrait_path}
            portraitAlt={saint.portrait_alt}
            portraitPosX={saint.portrait_pos_x}
            portraitPosY={saint.portrait_pos_y}
            tintPrimary={saint.tint_primary}
            tintSecondary={saint.tint_secondary}
            size="thumb"
            portraitHasThumb={saint.portrait_has_thumb === true}
            className="h-16 w-16 shrink-0 rounded-2xl"
            monogramClassName="text-2xl"
          />

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2">
              <h2
                className="font-serif-display truncate text-lg font-semibold leading-snug"
                style={{ color: 'var(--ink)' }}
              >
                {saint.name}
              </h2>
              {daysUntil === 0 ? (
                <span
                  className="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide"
                  style={{
                    background: 'var(--gold-soft)',
                    color: 'var(--gold-ink)',
                  }}
                >
                  Today
                </span>
              ) : null}
            </div>

            <p className="truncate text-xs font-medium" style={{ color: 'var(--muted)' }}>
              {feastLabel} · {formatCountdownLabel(daysUntil)}
            </p>

            {teaser ? (
              <p className="line-clamp-2 text-xs leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
                {teaser}
              </p>
            ) : null}
          </div>
        </Link>

        <FavouriteButton
          saintId={saint.id}
          saintSlug={saint.slug}
          saintName={saint.name}
          initialSaved
          variant="icon"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <Link
          href={`/saints/${saint.slug}`}
          prefetch={false}
          className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full border px-4 text-xs font-semibold transition active:scale-[0.98]"
          style={{
            background: 'var(--surface-2)',
            borderColor: 'var(--line)',
            color: 'var(--ink)',
          }}
        >
          Read story
        </Link>

        {hasPrayersOrNovena ? (
          <Link
            href={`/saints/${saint.slug}/prayers`}
            prefetch={false}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full px-4 text-xs font-semibold transition active:scale-[0.98]"
            style={{
              background: 'var(--action)',
              color: 'var(--action-ink)',
            }}
          >
            Pray
          </Link>
        ) : null}
      </div>
    </li>
  );
}
