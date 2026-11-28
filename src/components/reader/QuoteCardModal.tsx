'use client';

import { useEffect, useId, useRef, useState } from 'react';

export interface QuoteCardModalProps {
  open: boolean;
  onClose: () => void;
  saintName: string;
  saintSlug: string;
  quote: string;
  source?: string | null;
}

export function QuoteCardModal({
  open,
  onClose,
  saintName,
  saintSlug,
  quote,
  source,
}: QuoteCardModalProps) {
  const headingId = useId();
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [canNativeShare, setCanNativeShare] = useState(false);

  useEffect(() => {
    setCanNativeShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
  }, []);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    closeButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  const cardImageUrl = `/api/og/saint/${saintSlug}?format=card`;
  const shareUrl =
    typeof window !== 'undefined'
      ? new URL(`/saints/${saintSlug}`, window.location.origin).toString()
      : `/saints/${saintSlug}`;
  const trimmedSource = source?.trim() || null;

  function showFeedback(message: string) {
    setCopyFeedback(message);
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = setTimeout(() => {
      setCopyFeedback(null);
    }, 2500);
  }

  async function handleCopyLink() {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        showFeedback('Link copied to clipboard');
        return;
      } catch {
        showFeedback('Could not copy link');
        return;
      }
    }

    showFeedback('Copy the link from your browser address bar');
  }

  async function handleNativeShare() {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${saintName} · SAINTLY`,
          text: `“${quote}” — ${saintName}`,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }

    await handleCopyLink();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(5, 15, 31, 0.72)' }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        className="card-surface relative max-h-[90dvh] w-full max-w-[420px] overflow-y-auto p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="eyebrow">Quote Card</p>
            <h2
              id={headingId}
              className="font-serif-display truncate text-xl font-medium"
              style={{ color: 'var(--ink)' }}
            >
              {saintName}
            </h2>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close quote card"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full border transition active:scale-[0.96]"
            style={{
              background: 'var(--surface-2)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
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
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>

        <div
          className="rounded-2xl p-3"
          style={{ background: 'var(--surface-2)' }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={cardImageUrl}
            alt={`Quote card for ${saintName}`}
            className="mx-auto aspect-[4/5] w-full max-w-[300px] rounded-2xl object-cover shadow-[var(--shadow-sm)]"
            style={{ background: 'var(--royal)' }}
          />
        </div>

        <div className="space-y-1 text-center">
          <p
            className="font-serif-display text-lg italic leading-snug"
            style={{ color: 'var(--ink)' }}
          >
            &ldquo;{quote}&rdquo;
          </p>
          {trimmedSource ? (
            <p className="text-xs font-semibold" style={{ color: 'var(--gold-ink)' }}>
              {trimmedSource}
            </p>
          ) : null}
        </div>

        {copyFeedback ? (
          <p
            role="status"
            aria-live="polite"
            className="rounded-xl px-3 py-2 text-center text-xs font-medium"
            style={{
              background: 'var(--gold-soft)',
              color: 'var(--gold-ink)',
            }}
          >
            {copyFeedback}
          </p>
        ) : null}

        <div className="space-y-2.5">
          <a
            href={cardImageUrl}
            download={`${saintSlug}-quote-card.png`}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition active:scale-[0.98]"
            style={{
              background: 'var(--action)',
              color: 'var(--action-ink)',
            }}
          >
            Download Quote Card
          </a>

          <button
            type="button"
            onClick={handleCopyLink}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border px-5 text-sm font-semibold transition active:scale-[0.98]"
            style={{
              background: 'var(--surface-2)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            Copy link
          </button>

          {canNativeShare ? (
            <button
              type="button"
              onClick={handleNativeShare}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border px-5 text-sm font-semibold transition active:scale-[0.98]"
              style={{
                background: 'var(--surface)',
                borderColor: 'var(--line)',
                color: 'var(--action-outline)',
              }}
            >
              Share
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
