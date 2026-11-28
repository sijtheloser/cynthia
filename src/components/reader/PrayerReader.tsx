'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { updateReaderStepAction } from '@/app/(reader)/prayers/actions';
import { getReaderStepStorageKey } from '@/lib/offline/purge';
import { isRubricLine } from '@/lib/saints/format';

const READER_SCALES = [0.9, 1, 1.15, 1.3] as const;

export interface PrayerReaderProps {
  userId: string;
  initialReaderStep: number;
  eyebrow: string;
  title: string;
  kind: string;
  lines: string[];
  note?: string | null;
  backHref: string;
  backLabel: string;
  novenaHref?: string | null;
}

function clampReaderStep(rawStep: number): number {
  if (!Number.isFinite(rawStep)) return 1;
  return Math.max(0, Math.min(READER_SCALES.length - 1, Math.trunc(rawStep)));
}

export function PrayerReader({
  userId,
  initialReaderStep,
  eyebrow,
  title,
  kind,
  lines,
  note,
  backHref,
  backLabel,
  novenaHref,
}: PrayerReaderProps) {
  const [step, setStep] = useState(() => clampReaderStep(initialReaderStep));
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    let resolvedStep = clampReaderStep(initialReaderStep);

    try {
      const stored = localStorage.getItem(getReaderStepStorageKey(userId));
      if (stored !== null && /^[0-3]$/.test(stored.trim())) {
        resolvedStep = Number(stored.trim());
      }
    } catch {
      // Ignore storage access errors in restricted private browsing modes.
    }

    setStep(resolvedStep);
    document.documentElement.style.setProperty(
      '--reader-scale',
      String(READER_SCALES[resolvedStep] ?? 1),
    );
  }, [userId, initialReaderStep]);

  async function handleStepChange(delta: -1 | 1) {
    const nextStep = clampReaderStep(step + delta);
    if (nextStep === step) return;

    setStep(nextStep);
    setStatusMessage(null);
    document.documentElement.style.setProperty(
      '--reader-scale',
      String(READER_SCALES[nextStep] ?? 1),
    );

    try {
      localStorage.setItem(getReaderStepStorageKey(userId), String(nextStep));
    } catch {
      // Ignore storage access errors in restricted private browsing modes.
    }

    try {
      const result = await updateReaderStepAction({ readerStep: nextStep });
      if (!result.ok) {
        setStatusMessage(result.error);
      }
    } catch {
      // Preserve local reader scale offline without disrupting prayer reading.
    }
  }

  const visibleLines = lines.filter((line) => line.trim().length > 0);
  const trimmedNote = note?.trim() || null;

  return (
    <main className="min-h-[100dvh] pb-[calc(36px+var(--safe-bottom))]">
      <div
        className="sticky top-0 z-20 flex min-h-[44px] items-center justify-between gap-3 border-b px-5 py-3 backdrop-blur-md"
        style={{
          background: 'var(--bg)',
          borderColor: 'var(--line)',
        }}
      >
        <Link
          href={backHref}
          aria-label={backLabel}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full border transition active:scale-[0.96]"
          style={{
            background: 'var(--surface)',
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
            <path d="m15 18-6-6 6-6" />
          </svg>
        </Link>

        <div className="flex items-center gap-2" role="group" aria-label="Text size">
          <button
            type="button"
            onClick={() => void handleStepChange(-1)}
            disabled={step <= 0}
            aria-label="Smaller text"
            className="font-serif-display grid h-11 w-11 place-items-center rounded-full border text-sm font-semibold transition active:scale-[0.96] disabled:opacity-40"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            A
          </button>

          <button
            type="button"
            onClick={() => void handleStepChange(1)}
            disabled={step >= READER_SCALES.length - 1}
            aria-label="Larger text"
            className="font-serif-display grid h-11 w-11 place-items-center rounded-full border text-xl font-semibold transition active:scale-[0.96] disabled:opacity-40"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--line)',
              color: 'var(--ink)',
            }}
          >
            A
          </button>
        </div>
      </div>

      <article className="px-5 pt-6 space-y-6">
        {statusMessage ? (
          <div
            role="status"
            aria-live="polite"
            className="rounded-2xl border px-4 py-2.5 text-xs font-medium"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--line)',
              color: 'var(--ink-soft)',
            }}
          >
            {statusMessage}
          </div>
        ) : null}

        <header className="space-y-2.5 text-center">
          <p className="eyebrow">{eyebrow}</p>
          <h1
            className="font-serif-display text-3xl font-semibold leading-tight sm:text-[34px]"
            style={{ color: 'var(--ink)' }}
          >
            {title}
          </h1>
          <p className="text-sm font-medium" style={{ color: 'var(--muted)' }}>
            {kind}
          </p>
          <div className="flex items-center justify-center pt-1" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              style={{ color: 'var(--gold-ui)' }}
            >
              <path d="M12 4v16M7 9h10" />
            </svg>
          </div>
        </header>

        <div className="prayer-text space-y-4">
          {visibleLines.map((line, index) => (
            <p key={index} className={isRubricLine(line) ? 'rubric' : undefined}>
              {line}
            </p>
          ))}
        </div>

        {trimmedNote ? (
          <p
            className="rounded-2xl border px-4 py-3 text-sm leading-relaxed"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--line)',
              color: 'var(--ink-soft)',
            }}
          >
            {trimmedNote}
          </p>
        ) : null}

        {novenaHref ? (
          <div className="pt-2">
            <Link
              href={novenaHref}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border px-5 text-sm font-semibold transition active:scale-[0.98]"
              style={{
                background: 'var(--surface)',
                borderColor: 'var(--action-outline)',
                color: 'var(--action-outline)',
              }}
            >
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.9}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 3c1.6 1.8 2.2 3 2.2 4.1a2.2 2.2 0 0 1-4.4 0C9.8 6 10.4 4.8 12 3Z" />
                <path d="M9 12h6v9H9z" />
                <path d="M12 9.5V12" />
              </svg>
              Pray the nine-day novena
            </Link>
          </div>
        ) : null}
      </article>
    </main>
  );
}
