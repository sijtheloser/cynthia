'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useOfflineSyncContext } from '@/components/reader/OfflineSyncProvider';
import { enqueueOfflineMutation } from '@/lib/offline/idb';
import { getReaderStepStorageKey } from '@/lib/offline/purge';
import { isRubricLine } from '@/lib/saints/format';
import {
  removeNovenaAction,
  removeStandaloneNovenaAction,
  resetNovenaDaysAction,
  resetStandaloneNovenaDaysAction,
  saveNovenaIntentionAction,
  saveStandaloneNovenaIntentionAction,
  toggleNovenaDayAction,
  toggleStandaloneNovenaDayAction,
  updateNovenaReaderStepAction,
} from '@/lib/saints/user-actions';
import type { NovenaDayEntry } from '@/lib/supabase/database.types';

const READER_SCALES = [0.9, 1, 1.15, 1.3] as const;

export type NovenaTrackerTarget =
  | {
      kind: 'saint';
      saintId: string;
      saintSlug: string;
      saintName: string;
    }
  | {
      kind: 'standalone';
      novenaId: string;
      novenaSlug: string;
      subtitle: string | null;
    };

export interface NovenaTrackerCommonProps {
  userId: string;
  novena: {
    id: string;
    title: string;
    when_prayed: string | null;
    opening: string[];
    closing: string[];
    invocation: string;
    days: NovenaDayEntry[];
  };
  initialCompletedDays: boolean[];
  initialIntention: string | null;
  initialHasProgressRow: boolean;
  initialReaderStep: number;
}

export type NovenaTrackerProps =
  | (NovenaTrackerCommonProps & {
      target: NovenaTrackerTarget;
      saint?: never;
    })
  | (NovenaTrackerCommonProps & {
      saint: {
        id: string;
        slug: string;
        name: string;
        subtitle: string | null;
        feast_month: number;
        feast_day: number;
      };
      target?: never;
    });

function clampReaderStep(step: number): number {
  if (!Number.isInteger(step)) {
    const truncated = Math.trunc(step);
    return Math.max(0, Math.min(READER_SCALES.length - 1, Number.isNaN(truncated) ? 1 : truncated));
  }
  return Math.max(0, Math.min(READER_SCALES.length - 1, step));
}

function normalizeDays(days: readonly boolean[]): boolean[] {
  return Array.from({ length: 9 }, (_, index) => Boolean(days[index]));
}

function getInitialCurrentDay(days: readonly boolean[]): number {
  const firstUnprayed = days.findIndex((done) => !done);
  return firstUnprayed === -1 ? 8 : firstUnprayed;
}

export function NovenaTracker({
  userId,
  saint,
  target,
  novena,
  initialCompletedDays,
  initialIntention,
  initialHasProgressRow,
  initialReaderStep,
}: NovenaTrackerProps) {
  const { userId: contextUserId } = useOfflineSyncContext();
  const effectiveUserId = userId || contextUserId;
  const resolvedTarget: NovenaTrackerTarget = target ?? {
    kind: 'saint',
    saintId: saint.id,
    saintSlug: saint.slug,
    saintName: saint.name,
  };
  const normalizedInitialDays = normalizeDays(initialCompletedDays);

  const [completedDays, setCompletedDays] = useState<boolean[]>(normalizedInitialDays);
  const [currentDay, setCurrentDay] = useState<number>(() => getInitialCurrentDay(normalizedInitialDays));
  const [intentionDraft, setIntentionDraft] = useState<string>(initialIntention ?? '');
  const [savedIntention, setSavedIntention] = useState<string | null>(initialIntention);
  const [hasProgressRow, setHasProgressRow] = useState<boolean>(initialHasProgressRow);
  const [readerStep, setReaderStep] = useState<number>(() => clampReaderStep(initialReaderStep));

  const [togglingDay, setTogglingDay] = useState(false);
  const [savingIntention, setSavingIntention] = useState(false);
  const [resettingDays, setResettingDays] = useState(false);
  const [removingNovena, setRemovingNovena] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setCompletedDays(normalizeDays(initialCompletedDays));
  }, [initialCompletedDays]);

  useEffect(() => {
    setSavedIntention(initialIntention);
    setIntentionDraft(initialIntention ?? '');
  }, [initialIntention]);

  useEffect(() => {
    setHasProgressRow(initialHasProgressRow);
  }, [initialHasProgressRow]);

  useEffect(() => {
    let resolvedStep = clampReaderStep(initialReaderStep);
    try {
      const stored = localStorage.getItem(getReaderStepStorageKey(userId));
      if (stored !== null) {
        const parsed = Number(stored);
        if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 3) {
          resolvedStep = parsed;
        }
      }
    } catch {
      // Ignore storage read errors in restricted private browsing modes.
    }

    setReaderStep(resolvedStep);
    document.documentElement.style.setProperty('--reader-scale', String(READER_SCALES[resolvedStep] ?? 1));
  }, [userId, initialReaderStep]);

  async function handleStepChange(delta: -1 | 1) {
    const nextStep = clampReaderStep(readerStep + delta);
    if (nextStep === readerStep) return;

    setReaderStep(nextStep);
    document.documentElement.style.setProperty('--reader-scale', String(READER_SCALES[nextStep] ?? 1));

    try {
      localStorage.setItem(getReaderStepStorageKey(userId), String(nextStep));
    } catch {
      // Ignore storage write errors in restricted private browsing modes.
    }

    try {
      const result = await updateNovenaReaderStepAction({ readerStep: nextStep });
      if (!result.ok) {
        setErrorMessage(result.error);
      }
    } catch {
      // Preserve local reader scale offline without interrupting prayer reading.
    }
  }

  async function enqueueOfflineDayToggle(dayIndex: number, nextCompleted: boolean) {
    if (!effectiveUserId) return;
    if (resolvedTarget.kind === 'standalone') {
      await enqueueOfflineMutation({
        userId: effectiveUserId,
        kind: 'standalone_novena_day',
        novenaId: resolvedTarget.novenaId,
        novenaSlug: resolvedTarget.novenaSlug,
        dayIndex,
        completed: nextCompleted,
      });
    } else {
      await enqueueOfflineMutation({
        userId: effectiveUserId,
        kind: 'novena_day',
        saintId: resolvedTarget.saintId,
        saintSlug: resolvedTarget.saintSlug,
        dayIndex,
        completed: nextCompleted,
      });
    }
    setStatusMessage('Saved offline — will sync when connected.');
  }

  async function handleToggleSelectedDay() {
    if (togglingDay || resettingDays || removingNovena) return;
    const previousDays = completedDays;
    const previousHasProgressRow = hasProgressRow;
    const nextCompleted = !completedDays[currentDay];
    const optimisticDays = normalizeDays(completedDays);
    optimisticDays[currentDay] = nextCompleted;
    const isOfflineNow = typeof navigator !== 'undefined' && navigator.onLine === false;

    setTogglingDay(true);
    setErrorMessage(null);
    setStatusMessage(null);
    setCompletedDays(optimisticDays);
    setHasProgressRow(true);

    if (isOfflineNow && effectiveUserId) {
      try {
        await enqueueOfflineDayToggle(currentDay, nextCompleted);
      } catch {
        setCompletedDays(previousDays);
        setHasProgressRow(previousHasProgressRow);
        setErrorMessage('Could not update novena progress. Please try again.');
      } finally {
        setTogglingDay(false);
      }
      return;
    }

    try {
      const result =
        resolvedTarget.kind === 'standalone'
          ? await toggleStandaloneNovenaDayAction({
              novenaId: resolvedTarget.novenaId,
              novenaSlug: resolvedTarget.novenaSlug,
              dayIndex: currentDay,
              completed: nextCompleted,
            })
          : await toggleNovenaDayAction({
              saintId: resolvedTarget.saintId,
              saintSlug: resolvedTarget.saintSlug,
              dayIndex: currentDay,
              completed: nextCompleted,
            });

      if (!result.ok) {
        setCompletedDays(previousDays);
        setHasProgressRow(previousHasProgressRow);
        setErrorMessage(result.error);
        return;
      }

      setCompletedDays(normalizeDays(result.completedDays));
      setHasProgressRow(true);
      setStatusMessage(
        nextCompleted
          ? `Day ${currentDay + 1} marked as prayed.`
          : `Day ${currentDay + 1} marked as not prayed.`,
      );
    } catch (error) {
      if (
        effectiveUserId &&
        ((typeof navigator !== 'undefined' && navigator.onLine === false) ||
          error instanceof TypeError)
      ) {
        try {
          await enqueueOfflineDayToggle(currentDay, nextCompleted);
          return;
        } catch {
          // Fall through to rollback and error message.
        }
      }
      setCompletedDays(previousDays);
      setHasProgressRow(previousHasProgressRow);
      setErrorMessage('Could not update novena progress. Please try again.');
    } finally {
      setTogglingDay(false);
    }
  }

  async function handleSaveIntention(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingIntention || removingNovena) return;

    setSavingIntention(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const result =
        resolvedTarget.kind === 'standalone'
          ? await saveStandaloneNovenaIntentionAction({
              novenaId: resolvedTarget.novenaId,
              novenaSlug: resolvedTarget.novenaSlug,
              intention: intentionDraft,
            })
          : await saveNovenaIntentionAction({
              saintId: resolvedTarget.saintId,
              saintSlug: resolvedTarget.saintSlug,
              intention: intentionDraft,
            });

      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }

      setSavedIntention(result.intention);
      setIntentionDraft(result.intention ?? '');
      setHasProgressRow(true);
      setStatusMessage(result.intention ? 'Private intention saved.' : 'Private intention cleared.');
    } catch {
      setErrorMessage('Connect to the internet to update your private intention.');
    } finally {
      setSavingIntention(false);
    }
  }

  async function handleResetDays() {
    if (resettingDays || togglingDay || removingNovena) return;
    setResettingDays(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const result =
        resolvedTarget.kind === 'standalone'
          ? await resetStandaloneNovenaDaysAction({
              novenaId: resolvedTarget.novenaId,
              novenaSlug: resolvedTarget.novenaSlug,
            })
          : await resetNovenaDaysAction({
              saintId: resolvedTarget.saintId,
              saintSlug: resolvedTarget.saintSlug,
            });

      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }

      setCompletedDays(normalizeDays(result.completedDays));
      setCurrentDay(0);
      setSavedIntention(result.intention);
      if (result.intention !== null) {
        setIntentionDraft(result.intention);
      }
      setStatusMessage('Novena days reset to 0 of 9. Your private intention was kept.');
    } catch {
      setErrorMessage('Connect to the internet to reset novena days.');
    } finally {
      setResettingDays(false);
    }
  }

  async function handleRemoveNovena() {
    if (removingNovena || resettingDays || togglingDay) return;
    setRemovingNovena(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const result =
        resolvedTarget.kind === 'standalone'
          ? await removeStandaloneNovenaAction({
              novenaId: resolvedTarget.novenaId,
              novenaSlug: resolvedTarget.novenaSlug,
            })
          : await removeNovenaAction({
              saintId: resolvedTarget.saintId,
              saintSlug: resolvedTarget.saintSlug,
            });

      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }

      setCompletedDays(normalizeDays([]));
      setCurrentDay(0);
      setSavedIntention(null);
      setIntentionDraft('');
      setHasProgressRow(false);
      setStatusMessage('Novena removed from your progress.');
    } catch {
      setErrorMessage('Connect to the internet to remove this novena.');
    } finally {
      setRemovingNovena(false);
    }
  }

  const completedCount = completedDays.filter(Boolean).length;
  const allCompleted = completedCount === 9;
  const selectedDay = novena.days[currentDay] ?? {
    theme: `Day ${currentDay + 1}`,
    text: '',
  };
  const selectedDayCompleted = Boolean(completedDays[currentDay]);
  const reflectionParagraphs = selectedDay.text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const openingLines = novena.opening.map((line) => line.trim()).filter(Boolean);
  const closingLines = novena.closing.map((line) => line.trim()).filter(Boolean);
  const backHref =
    resolvedTarget.kind === 'standalone'
      ? '/prayers?tab=novenas'
      : `/saints/${resolvedTarget.saintSlug}/prayers`;
  const backLabel =
    resolvedTarget.kind === 'standalone'
      ? 'Back to Novenas'
      : `Back to ${resolvedTarget.saintName} prayers`;
  const headerSubtitle =
    resolvedTarget.kind === 'standalone'
      ? resolvedTarget.subtitle?.trim() || 'General Devotion'
      : resolvedTarget.saintName;
  const completionText =
    resolvedTarget.kind === 'standalone'
      ? `Novena complete · You prayed all nine days of ${novena.title}.`
      : `Novena complete · You prayed all nine days with ${resolvedTarget.saintName}.`;

  return (
    <main className="pb-[calc(36px+var(--safe-bottom))]">
      {/* Sticky Reader Bar */}
      <div
        className="sticky top-0 z-20 flex items-center justify-between border-b px-5 py-3"
        style={{
          background: 'var(--bg)',
          borderColor: 'var(--line)',
        }}
      >
        <Link
          href={backHref}
          aria-label={backLabel}
          className="grid h-11 w-11 min-h-[44px] min-w-[44px] place-items-center rounded-full border transition active:scale-[0.96]"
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
            disabled={readerStep <= 0}
            aria-label="Smaller text"
            className="font-serif-display grid h-11 w-11 min-h-[44px] min-w-[44px] place-items-center rounded-full border text-sm font-semibold transition active:scale-[0.96] disabled:opacity-45"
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
            disabled={readerStep >= READER_SCALES.length - 1}
            aria-label="Larger text"
            className="font-serif-display grid h-11 w-11 min-h-[44px] min-w-[44px] place-items-center rounded-full border text-lg font-semibold transition active:scale-[0.96] disabled:opacity-45"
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

      <div className="space-y-6 px-5 pt-5">
        {/* Header */}
        <header className="space-y-2 text-center">
          <p className="eyebrow">Nine days of prayer</p>
          <h1
            className="font-serif-display text-3xl font-semibold leading-tight"
            style={{ color: 'var(--ink)' }}
          >
            {novena.title}
          </h1>
          <p className="text-sm font-medium" style={{ color: 'var(--ink-soft)' }}>
            {headerSubtitle}
          </p>
          {novena.when_prayed ? (
            <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
              {novena.when_prayed}
            </p>
          ) : null}
        </header>

        {/* Responsive 5+4 (>= 360px) / 3x3 (< 360px) Day Selector */}
        <section className="space-y-2.5" aria-label="Choose a novena day">
          <div
            role="group"
            aria-label="Novena days"
            className="mx-auto flex max-w-[172px] flex-wrap justify-center gap-2.5 min-[360px]:max-w-[288px]"
          >
            {completedDays.map((done, index) => {
              const isActive = index === currentDay;
              const style = isActive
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
                    };

              return (
                <button
                  key={index}
                  type="button"
                  onClick={() => setCurrentDay(index)}
                  aria-pressed={isActive}
                  aria-label={`Day ${index + 1}${done ? ', prayed' : ''}`}
                  className="grid h-12 w-12 min-h-[44px] min-w-[44px] shrink-0 place-items-center rounded-full border text-sm font-semibold transition active:scale-[0.96]"
                  style={style}
                >
                  {done && !isActive ? (
                    <svg
                      viewBox="0 0 24 24"
                      className="h-5 w-5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2.4}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  ) : (
                    index + 1
                  )}
                </button>
              );
            })}
          </div>

          <p className="text-center text-xs font-medium" style={{ color: 'var(--muted)' }}>
            {completedCount} of 9 days prayed
          </p>
        </section>

        {/* Feedback / Errors */}
        {errorMessage ? (
          <div
            role="alert"
            className="rounded-2xl border px-4 py-3 text-xs font-medium"
            style={{
              background: 'var(--gold-soft)',
              borderColor: 'var(--gold-ui)',
              color: 'var(--ink)',
            }}
          >
            {errorMessage}
          </div>
        ) : null}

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

        {/* Completion Banner */}
        {allCompleted ? (
          <section
            aria-label="Novena completion"
            className="rounded-[var(--radius)] border p-4 text-center space-y-1"
            style={{
              background: 'var(--gold-soft)',
              borderColor: 'var(--gold-ui)',
            }}
          >
            <p className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--gold-ink)' }}>
              Novena complete
            </p>
            <p className="text-sm font-medium leading-relaxed" style={{ color: 'var(--ink)' }}>
              {completionText}
            </p>
          </section>
        ) : null}

        {/* Private Intention Card */}
        <section className="card-surface p-5 space-y-3" aria-label="Private intention">
          <div className="space-y-1">
            <label htmlFor="novena-intention" className="eyebrow block">
              Your private intention
            </label>
            <p className="text-xs" style={{ color: 'var(--muted)' }}>
              Kept private to your account
            </p>
          </div>

          <form onSubmit={(event) => void handleSaveIntention(event)} className="space-y-3">
            <textarea
              id="novena-intention"
              value={intentionDraft}
              onChange={(event) => setIntentionDraft(event.target.value)}
              maxLength={500}
              rows={3}
              placeholder="Write a personal intention to hold in prayer..."
              className="w-full rounded-2xl border px-3.5 py-2.5 text-sm leading-relaxed outline-none transition"
              style={{
                background: 'var(--surface-2)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            />

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs" style={{ color: 'var(--muted)' }}>
                {savedIntention ? 'Saved privately' : `${intentionDraft.length}/500`}
              </span>

              <button
                type="submit"
                disabled={savingIntention || removingNovena}
                className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-5 text-xs font-semibold transition active:scale-[0.98] disabled:opacity-60"
                style={{
                  background: 'var(--surface-2)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              >
                {savingIntention ? 'Saving…' : 'Save intention'}
              </button>
            </div>
          </form>
        </section>

        {/* Selected Day Reflection */}
        <section className="card-surface p-5 space-y-3" aria-label={`Day ${currentDay + 1} reflection`}>
          <p className="eyebrow">
            Day {currentDay + 1} of 9{selectedDayCompleted ? ' · prayed' : ''}
          </p>
          <h2 className="font-serif-display text-2xl font-medium leading-snug" style={{ color: 'var(--ink)' }}>
            {selectedDay.theme}
          </h2>
          <div className="prayer-text space-y-3">
            {reflectionParagraphs.map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </div>
        </section>

        {/* Opening & Closing Novena Prayers */}
        <section className="prayer-text space-y-4 pt-1" aria-label="Novena prayers">
          {openingLines.length > 0 ? (
            <div className="space-y-3">
              <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
                Novena prayer
              </h2>
              {openingLines.map((line, index) => (
                <p key={index} className={isRubricLine(line) ? 'rubric' : undefined}>
                  {line}
                </p>
              ))}
            </div>
          ) : null}

          <div className="space-y-3 pt-2">
            <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
              To finish
            </h2>
            {closingLines.map((line, index) => (
              <p key={index} className={isRubricLine(line) ? 'rubric' : undefined}>
                {line}
              </p>
            ))}
            {novena.invocation.trim() ? (
              <p className="font-medium pt-1">{novena.invocation.trim()}</p>
            ) : null}
          </div>
        </section>

        {/* Footer Controls */}
        <footer className="space-y-3 pt-2">
          <button
            type="button"
            onClick={() => void handleToggleSelectedDay()}
            disabled={togglingDay || resettingDays || removingNovena}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full border px-5 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-60"
            style={
              selectedDayCompleted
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
            {selectedDayCompleted
              ? `Mark day ${currentDay + 1} as not prayed`
              : `I prayed day ${currentDay + 1}`}
          </button>

          {completedCount > 0 || hasProgressRow ? (
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => void handleResetDays()}
                disabled={resettingDays || togglingDay || removingNovena}
                className="flex min-h-[44px] items-center justify-center rounded-full border px-4 text-xs font-semibold transition active:scale-[0.98] disabled:opacity-60"
                style={{
                  background: 'var(--surface)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              >
                {resettingDays ? 'Resetting…' : 'Reset days'}
              </button>

              <button
                type="button"
                onClick={() => void handleRemoveNovena()}
                disabled={removingNovena || resettingDays || togglingDay}
                className="flex min-h-[44px] items-center justify-center rounded-full border px-4 text-xs font-semibold transition active:scale-[0.98] disabled:opacity-60"
                style={{
                  background: 'var(--surface)',
                  borderColor: 'var(--line)',
                  color: 'var(--muted)',
                }}
              >
                {removingNovena ? 'Removing…' : 'Remove novena'}
              </button>
            </div>
          ) : null}
        </footer>
      </div>
    </main>
  );
}
