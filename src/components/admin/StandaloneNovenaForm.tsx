'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useState, type CSSProperties } from 'react';
import {
  deleteStandaloneNovenaAction,
  saveStandaloneNovenaAction,
  setStandaloneNovenaStatusAction,
} from '@/app/admin/novenas/actions';
import {
  cleanDraftNovenaDays,
  cleanDraftNovenaInvocation,
  cleanDraftNovenaOpening,
  type AdminStandaloneNovenaEditorRecord,
} from '@/lib/saints/admin-queries';
import { isRubricLine, slugifySaintName } from '@/lib/saints/format';
import { DEFAULT_NOVENA_CLOSING, formatZodActionError } from '@/lib/saints/schemas';
import { SaveStandaloneNovenaInputSchema } from '@/lib/saints/standalone-novena-schemas';

const PREVIEW_SCALES = [0.9, 1, 1.15, 1.3] as const;

export interface StandaloneNovenaFormProps {
  mode: 'create' | 'edit';
  initialNovena?: AdminStandaloneNovenaEditorRecord;
}

interface DayDraftState {
  theme: string;
  text: string;
}

function splitParagraphs(raw: string): string[] {
  return raw
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

function toInitialDays(initialNovena?: AdminStandaloneNovenaEditorRecord): DayDraftState[] {
  if (!initialNovena) {
    return Array.from({ length: 9 }, () => ({ theme: '', text: '' }));
  }
  return cleanDraftNovenaDays(initialNovena.days);
}

export function StandaloneNovenaForm({ mode, initialNovena }: StandaloneNovenaFormProps) {
  const router = useRouter();
  const baseId = useId();
  const novenaId = initialNovena?.id;

  const [title, setTitle] = useState(initialNovena?.title ?? '');
  const [slug, setSlug] = useState(initialNovena?.slug ?? '');
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(() =>
    Boolean(
      mode === 'edit' &&
        initialNovena &&
        initialNovena.slug !== slugifySaintName(initialNovena.title),
    ),
  );
  const [subtitle, setSubtitle] = useState(initialNovena?.subtitle ?? '');
  const [whenPrayed, setWhenPrayed] = useState(initialNovena?.when_prayed ?? '');
  const [sortOrderInput, setSortOrderInput] = useState(
    String(initialNovena?.sort_order ?? 0),
  );
  const [openingRaw, setOpeningRaw] = useState(() =>
    initialNovena ? cleanDraftNovenaOpening(initialNovena.opening).join('\n\n') : '',
  );
  const [closingRaw, setClosingRaw] = useState(() => {
    const lines = initialNovena?.closing?.map((line) => line.trim()).filter(Boolean) ?? [];
    return lines.length > 0 ? lines.join('\n\n') : DEFAULT_NOVENA_CLOSING;
  });
  const [invocation, setInvocation] = useState(() =>
    initialNovena ? cleanDraftNovenaInvocation(initialNovena.invocation) : '',
  );
  const [days, setDays] = useState<DayDraftState[]>(() => toInitialDays(initialNovena));

  const [currentStatus, setCurrentStatus] = useState<'draft' | 'published'>(
    initialNovena?.status ?? 'draft',
  );
  const [publishedAt, setPublishedAt] = useState<string | null>(
    initialNovena?.published_at ?? null,
  );

  const [mobilePane, setMobilePane] = useState<'edit' | 'preview'>('edit');
  const [previewStep, setPreviewStep] = useState<number>(1);
  const [selectedPreviewDayIndex, setSelectedPreviewDayIndex] = useState<number>(0);

  const [savingTarget, setSavingTarget] = useState<'draft' | 'published' | null>(null);
  const [unpublishing, setUnpublishing] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const isSlugLocked = publishedAt !== null;
  const isBusy = savingTarget !== null || unpublishing || deleting;

  const previewScale = PREVIEW_SCALES[previewStep] ?? 1;
  const previewContainerStyle: CSSProperties & { '--reader-scale': string } = {
    background: 'var(--bg)',
    borderColor: 'var(--line)',
    boxShadow: 'var(--shadow)',
    '--reader-scale': String(previewScale),
  };

  const safePreviewDayIndex = Math.max(0, Math.min(8, selectedPreviewDayIndex));
  const activePreviewDay = days[safePreviewDayIndex] ?? { theme: '', text: '' };
  const openingPreviewLines = splitParagraphs(openingRaw);
  const closingPreviewLines = splitParagraphs(closingRaw);
  const completedDayCount = days.filter(
    (day) => day.theme.trim().length > 0 && day.text.trim().length > 0,
  ).length;

  function handleTitleChange(nextTitle: string) {
    setTitle(nextTitle);
    if (!isSlugLocked && !slugManuallyEdited) {
      setSlug(slugifySaintName(nextTitle));
    }
  }

  function handleSlugChange(nextSlug: string) {
    if (isSlugLocked) return;
    setSlugManuallyEdited(true);
    setSlug(nextSlug);
  }

  function handleSlugBlur() {
    if (isSlugLocked) return;
    const cleaned = slugifySaintName(slug) || slugifySaintName(title);
    setSlug(cleaned);
  }

  function updateDay(dayIndex: number, patch: Partial<DayDraftState>) {
    setDays((prev) =>
      prev.map((day, idx) => (idx === dayIndex ? { ...day, ...patch } : day)),
    );
  }

  async function handleSave(targetStatus: 'draft' | 'published') {
    if (isBusy) return;
    setErrorMessage(null);
    setStatusMessage(null);

    const trimmedSort = sortOrderInput.trim();
    const parsedSortOrder = trimmedSort === '' ? 0 : Number(trimmedSort);
    if (!Number.isInteger(parsedSortOrder)) {
      setErrorMessage('Sort order must be a whole number.');
      return;
    }

    const effectiveSlug = isSlugLocked
      ? slug
      : slugifySaintName(slug) || (!slugManuallyEdited ? slugifySaintName(title) || 'novena' : '');

    const closingLines = splitParagraphs(closingRaw);
    const candidate = {
      ...(novenaId ? { id: novenaId } : {}),
      slug: effectiveSlug,
      title,
      subtitle: subtitle.trim() || null,
      whenPrayed: whenPrayed.trim() || null,
      sortOrder: parsedSortOrder,
      status: targetStatus,
      opening: splitParagraphs(openingRaw),
      closing: closingLines.length > 0 ? closingLines : [DEFAULT_NOVENA_CLOSING],
      invocation,
      days: days.map((day) => ({
        theme: day.theme.trim(),
        text: day.text.trim(),
      })),
    };

    const validated = SaveStandaloneNovenaInputSchema.safeParse(candidate);
    if (!validated.success) {
      setErrorMessage(formatZodActionError(validated.error));
      return;
    }

    setSavingTarget(targetStatus);
    try {
      const result = await saveStandaloneNovenaAction(validated.data);
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }

      if (mode === 'create') {
        router.push(`/admin/novenas/${result.id}`);
        router.refresh();
        return;
      }

      setCurrentStatus(result.status);
      setSlug(result.slug);
      if (result.status === 'published' && publishedAt === null) {
        setPublishedAt(new Date().toISOString());
      }
      setStatusMessage(
        result.status === 'published' ? 'Published novena changes saved.' : 'Draft saved.',
      );
      router.refresh();
    } catch {
      setErrorMessage('Could not save novena. Please try again.');
    } finally {
      setSavingTarget(null);
    }
  }

  async function handleUnpublish() {
    if (!novenaId || isBusy) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setUnpublishing(true);

    try {
      const result = await setStandaloneNovenaStatusAction({
        id: novenaId,
        status: 'draft',
      });
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }

      setCurrentStatus('draft');
      setStatusMessage(
        'Novena unpublished to Draft. Its original publish date and URL slug are preserved.',
      );
      router.refresh();
    } catch {
      setErrorMessage('Could not unpublish novena. Please try again.');
    } finally {
      setUnpublishing(false);
    }
  }

  async function handleConfirmDelete() {
    if (!novenaId || isBusy) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setDeleting(true);

    try {
      const result = await deleteStandaloneNovenaAction({ id: novenaId });
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }

      router.push('/admin/novenas');
      router.refresh();
    } catch {
      setErrorMessage('Could not delete novena. Please try again.');
    } finally {
      setDeleting(false);
    }
  }

  const inputStyle = {
    background: 'var(--surface-2)',
    borderColor: 'var(--line)',
    color: 'var(--ink)',
  };

  return (
    <div className="space-y-4">
      {/* Sticky mobile Edit | Live Preview switcher below 960px */}
      <div
        className="sticky top-2 z-20 min-[960px]:hidden rounded-2xl border p-1.5 backdrop-blur-md"
        style={{
          background: 'var(--surface)',
          borderColor: 'var(--line)',
          boxShadow: 'var(--shadow-sm)',
        }}
      >
        <div role="group" aria-label="Editor view mode" className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            aria-pressed={mobilePane === 'edit'}
            onClick={() => setMobilePane('edit')}
            className="flex min-h-[44px] items-center justify-center rounded-xl px-4 text-sm font-semibold transition"
            style={
              mobilePane === 'edit'
                ? {
                    background: 'var(--action)',
                    color: 'var(--action-ink)',
                  }
                : {
                    background: 'transparent',
                    color: 'var(--muted)',
                  }
            }
          >
            Edit
          </button>

          <button
            type="button"
            aria-pressed={mobilePane === 'preview'}
            onClick={() => setMobilePane('preview')}
            className="flex min-h-[44px] items-center justify-center rounded-xl px-4 text-sm font-semibold transition"
            style={
              mobilePane === 'preview'
                ? {
                    background: 'var(--action)',
                    color: 'var(--action-ink)',
                  }
                : {
                    background: 'transparent',
                    color: 'var(--muted)',
                  }
            }
          >
            Live Preview
          </button>
        </div>
      </div>

      <div className="grid gap-6 min-[960px]:grid-cols-[minmax(0,1fr)_390px] min-[960px]:items-start">
        {/* Form Pane */}
        <section
          aria-label="Standalone novena details"
          data-testid="standalone-novena-editor-pane"
          data-active={mobilePane === 'edit' ? 'true' : 'false'}
          className={
            mobilePane === 'edit'
              ? 'block space-y-5'
              : 'hidden min-[960px]:block space-y-5'
          }
        >
          <div className="card-surface p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold"
                  style={{
                    background:
                      currentStatus === 'draft' ? 'var(--gold-soft)' : 'var(--surface-2)',
                    color: currentStatus === 'draft' ? 'var(--gold-ink)' : 'var(--ink)',
                  }}
                >
                  {currentStatus === 'draft' ? 'Draft' : 'Published'}
                </span>
                {currentStatus === 'published' && slug ? (
                  <Link
                    href={`/prayers/novenas/${slug}`}
                    className="inline-flex min-h-[44px] items-center px-2 text-xs font-semibold underline-offset-4 hover:underline"
                    style={{ color: 'var(--action-outline)' }}
                  >
                    Open in Reader
                  </Link>
                ) : null}
              </div>

              <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                /prayers/novenas/{slug || 'novena'}
              </span>
            </div>

            {errorMessage ? (
              <div
                role="alert"
                className="rounded-2xl border px-4 py-3 text-sm font-medium"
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
                className="rounded-2xl border px-4 py-3 text-sm font-medium"
                style={{
                  background: 'var(--surface-2)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              >
                {statusMessage}
              </div>
            ) : null}

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor={`${baseId}-title`}
                  className="block text-sm font-semibold"
                  style={{ color: 'var(--ink)' }}
                >
                  Novena Title
                </label>
                <input
                  id={`${baseId}-title`}
                  type="text"
                  value={title}
                  onChange={(event) => handleTitleChange(event.target.value)}
                  maxLength={160}
                  placeholder="e.g., Novena to the Sacred Heart of Jesus"
                  className="min-h-[44px] w-full rounded-2xl border px-4 text-sm"
                  style={inputStyle}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={`${baseId}-slug`}
                    className="block text-sm font-semibold"
                    style={{ color: 'var(--ink)' }}
                  >
                    URL Slug
                  </label>
                  {isSlugLocked ? (
                    <span
                      className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                      style={{
                        background: 'var(--gold-soft)',
                        color: 'var(--gold-ink)',
                      }}
                    >
                      Locked
                    </span>
                  ) : null}
                </div>
                <input
                  id={`${baseId}-slug`}
                  type="text"
                  value={slug}
                  readOnly={isSlugLocked}
                  aria-readonly={isSlugLocked ? 'true' : undefined}
                  onChange={(event) => handleSlugChange(event.target.value)}
                  onBlur={handleSlugBlur}
                  maxLength={120}
                  placeholder="sacred-heart-of-jesus"
                  className="min-h-[44px] w-full rounded-2xl border px-4 text-sm read-only:opacity-75"
                  style={inputStyle}
                />
                {isSlugLocked ? (
                  <p className="text-xs font-medium" style={{ color: 'var(--gold-ink)' }}>
                    Slug locked after first publish so shared novena links (/prayers/novenas/
                    {slug}) never break.
                  </p>
                ) : (
                  <p className="text-xs" style={{ color: 'var(--muted)' }}>
                    Auto-generated from title. Lowercase letters, numbers, and hyphens only.
                  </p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor={`${baseId}-subtitle`}
                    className="block text-sm font-semibold"
                    style={{ color: 'var(--ink)' }}
                  >
                    Subtitle (Optional)
                  </label>
                  <input
                    id={`${baseId}-subtitle`}
                    type="text"
                    value={subtitle}
                    onChange={(event) => setSubtitle(event.target.value)}
                    maxLength={180}
                    placeholder="e.g., Nine days of trust in the Heart of Christ"
                    className="min-h-[44px] w-full rounded-2xl border px-4 text-sm"
                    style={inputStyle}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor={`${baseId}-sort-order`}
                    className="block text-sm font-semibold"
                    style={{ color: 'var(--ink)' }}
                  >
                    Sort Order
                  </label>
                  <input
                    id={`${baseId}-sort-order`}
                    type="number"
                    step={1}
                    min={-9999}
                    max={9999}
                    value={sortOrderInput}
                    onChange={(event) => setSortOrderInput(event.target.value)}
                    className="min-h-[44px] w-full rounded-2xl border px-4 text-sm"
                    style={inputStyle}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={`${baseId}-when-prayed`}
                  className="block text-sm font-semibold"
                  style={{ color: 'var(--ink)' }}
                >
                  When Prayed (Optional)
                </label>
                <input
                  id={`${baseId}-when-prayed`}
                  type="text"
                  value={whenPrayed}
                  onChange={(event) => setWhenPrayed(event.target.value)}
                  maxLength={180}
                  placeholder="e.g., Traditionally nine days before Pentecost, or any nine days"
                  className="min-h-[44px] w-full rounded-2xl border px-4 text-sm"
                  style={inputStyle}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={`${baseId}-opening`}
                  className="block text-sm font-semibold"
                  style={{ color: 'var(--ink)' }}
                >
                  Opening Prayer
                </label>
                <textarea
                  id={`${baseId}-opening`}
                  rows={5}
                  value={openingRaw}
                  onChange={(event) => setOpeningRaw(event.target.value)}
                  placeholder="Enter opening prayer paragraphs separated by a blank line…"
                  className="w-full rounded-2xl border px-4 py-3 text-sm leading-relaxed"
                  style={inputStyle}
                />
                <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                  Separate paragraphs with a blank line. Wrap rubric directions in parentheses like{' '}
                  <code>(Make the Sign of the Cross.)</code> to style them in italic rubric type.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor={`${baseId}-closing`}
                    className="block text-sm font-semibold"
                    style={{ color: 'var(--ink)' }}
                  >
                    Closing Prayer
                  </label>
                  <textarea
                    id={`${baseId}-closing`}
                    rows={3}
                    value={closingRaw}
                    onChange={(event) => setClosingRaw(event.target.value)}
                    placeholder={DEFAULT_NOVENA_CLOSING}
                    className="w-full rounded-2xl border px-4 py-3 text-sm leading-relaxed"
                    style={inputStyle}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor={`${baseId}-invocation`}
                    className="block text-sm font-semibold"
                    style={{ color: 'var(--ink)' }}
                  >
                    Final Invocation
                  </label>
                  <input
                    id={`${baseId}-invocation`}
                    type="text"
                    value={invocation}
                    onChange={(event) => setInvocation(event.target.value)}
                    maxLength={200}
                    placeholder="e.g., Sacred Heart of Jesus, I place all my trust in you."
                    className="min-h-[44px] w-full rounded-2xl border px-4 text-sm"
                    style={inputStyle}
                  />
                  <p className="text-xs" style={{ color: 'var(--muted)' }}>
                    Spoken at the end of each day&apos;s prayer.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Days 1 to 9 */}
          <section className="card-surface p-5 sm:p-6 space-y-4" aria-label="Nine daily reflections">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <p className="eyebrow">Days 1 to 9</p>
                <h2
                  className="font-serif-display text-2xl font-medium"
                  style={{ color: 'var(--ink)' }}
                >
                  Daily Themes &amp; Reflections
                </h2>
              </div>
              <span
                className="inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold"
                style={{
                  background: completedDayCount === 9 ? 'var(--surface-2)' : 'var(--gold-soft)',
                  color: completedDayCount === 9 ? 'var(--ink)' : 'var(--gold-ink)',
                }}
              >
                {completedDayCount} / 9 days ready
              </span>
            </div>

            <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
              You can save a partial draft at any time. All 9 daily themes and reflections are
              required before publishing.
            </p>

            <div className="grid gap-3">
              {days.map((day, dayIndex) => (
                <div
                  key={dayIndex}
                  className="rounded-2xl border p-4 space-y-2.5"
                  style={{
                    background: 'var(--surface)',
                    borderColor: 'var(--line)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="eyebrow">Day {dayIndex + 1}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPreviewDayIndex(dayIndex);
                        setMobilePane('preview');
                      }}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-full px-3 text-xs font-semibold transition active:scale-[0.98]"
                      style={{
                        background: 'var(--surface-2)',
                        color: 'var(--action-outline)',
                      }}
                    >
                      Preview Day {dayIndex + 1}
                    </button>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor={`${baseId}-day-theme-${dayIndex}`}
                      className="block text-xs font-semibold"
                      style={{ color: 'var(--ink)' }}
                    >
                      Day {dayIndex + 1} Theme
                    </label>
                    <input
                      id={`${baseId}-day-theme-${dayIndex}`}
                      type="text"
                      value={day.theme}
                      onChange={(event) => updateDay(dayIndex, { theme: event.target.value })}
                      maxLength={160}
                      placeholder={`Day ${dayIndex + 1} theme`}
                      className="min-h-[44px] w-full rounded-2xl border px-3.5 py-2 text-sm"
                      style={inputStyle}
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor={`${baseId}-day-text-${dayIndex}`}
                      className="block text-xs font-semibold"
                      style={{ color: 'var(--ink)' }}
                    >
                      Day {dayIndex + 1} Reflection
                    </label>
                    <textarea
                      id={`${baseId}-day-text-${dayIndex}`}
                      rows={3}
                      value={day.text}
                      onChange={(event) => updateDay(dayIndex, { text: event.target.value })}
                      placeholder={`Day ${dayIndex + 1} reflection`}
                      className="w-full rounded-2xl border px-3.5 py-2.5 text-sm leading-relaxed"
                      style={inputStyle}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Action Bar */}
          <section className="card-surface p-5 space-y-4" aria-label="Save and publish actions">
            {errorMessage ? (
              <div
                role="alert"
                className="rounded-2xl border px-4 py-3 text-sm font-medium"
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
                className="rounded-2xl border px-4 py-3 text-sm font-medium"
                style={{
                  background: 'var(--surface-2)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              >
                {statusMessage}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-3">
              {currentStatus === 'draft' ? (
                <>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleSave('draft')}
                    className="inline-flex min-h-[48px] items-center justify-center rounded-full border px-5 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-50"
                    style={{
                      background: 'var(--surface)',
                      borderColor: 'var(--action-outline)',
                      color: 'var(--action-outline)',
                    }}
                  >
                    {savingTarget === 'draft' ? 'Saving Draft…' : 'Save Draft'}
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleSave('published')}
                    className="inline-flex min-h-[48px] items-center justify-center rounded-full px-6 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-50"
                    style={{
                      background: 'var(--action)',
                      color: 'var(--action-ink)',
                    }}
                  >
                    {savingTarget === 'published' ? 'Publishing…' : 'Publish'}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleSave('published')}
                    className="inline-flex min-h-[48px] items-center justify-center rounded-full px-6 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-50"
                    style={{
                      background: 'var(--action)',
                      color: 'var(--action-ink)',
                    }}
                  >
                    {savingTarget === 'published' ? 'Saving…' : 'Save Published Changes'}
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleUnpublish()}
                    className="inline-flex min-h-[48px] items-center justify-center rounded-full border px-5 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-50"
                    style={{
                      background: 'var(--surface)',
                      borderColor: 'var(--line)',
                      color: 'var(--ink)',
                    }}
                  >
                    {unpublishing ? 'Unpublishing…' : 'Unpublish'}
                  </button>
                </>
              )}

              {novenaId && !showDeleteConfirm ? (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setShowDeleteConfirm(true)}
                  className="ml-auto inline-flex min-h-[48px] items-center justify-center rounded-full border px-5 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-50"
                  style={{
                    background: 'var(--surface)',
                    borderColor: 'var(--line)',
                    color: 'var(--gold-ink)',
                  }}
                >
                  Delete
                </button>
              ) : null}
            </div>

            {novenaId && showDeleteConfirm ? (
              <div
                className="flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between"
                style={{
                  background: 'var(--gold-soft)',
                  borderColor: 'var(--gold-ui)',
                }}
              >
                <p className="text-sm font-medium" style={{ color: 'var(--ink)' }}>
                  Delete this standalone novena permanently?
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setShowDeleteConfirm(false)}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-4 text-sm font-semibold"
                    style={{
                      background: 'var(--surface)',
                      borderColor: 'var(--line)',
                      color: 'var(--ink)',
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleConfirmDelete()}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full px-5 text-sm font-semibold"
                    style={{
                      background: 'var(--action)',
                      color: 'var(--action-ink)',
                    }}
                  >
                    {deleting ? 'Deleting…' : 'Confirm Delete'}
                  </button>
                </div>
              </div>
            ) : null}
          </section>
        </section>

        {/* Live 390px Mobile Reader Preview Pane */}
        <aside
          aria-label="Live mobile novena preview"
          data-testid="standalone-novena-preview-pane"
          data-active={mobilePane === 'preview' ? 'true' : 'false'}
          className={
            mobilePane === 'preview'
              ? 'block space-y-2.5'
              : 'hidden min-[960px]:block min-[960px]:sticky min-[960px]:top-4 space-y-2.5'
          }
        >
          <div className="flex items-center justify-between px-1">
            <p className="eyebrow">390px Mobile Preview</p>
            <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
              Scale {previewScale}×
            </span>
          </div>

          <div
            data-testid="standalone-novena-live-preview"
            className="mx-auto w-full max-w-[390px] overflow-hidden rounded-[28px] border"
            style={previewContainerStyle}
          >
            {/* Preview Top Bar */}
            <div
              className="flex min-h-[44px] items-center justify-between gap-3 border-b px-5 py-3"
              style={{
                background: 'var(--bg)',
                borderColor: 'var(--line)',
              }}
            >
              <span
                aria-hidden="true"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full border"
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
                >
                  <path d="m15 18-6-6 6-6" />
                </svg>
              </span>

              <div className="flex items-center gap-2" role="group" aria-label="Preview text size">
                <button
                  type="button"
                  onClick={() => setPreviewStep((step) => Math.max(0, step - 1))}
                  disabled={previewStep <= 0}
                  aria-label="A- smaller preview text"
                  className="font-serif-display grid h-11 w-11 place-items-center rounded-full border text-sm font-semibold transition active:scale-[0.96] disabled:opacity-40"
                  style={{
                    background: 'var(--surface)',
                    borderColor: 'var(--line)',
                    color: 'var(--ink)',
                  }}
                >
                  A-
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setPreviewStep((step) => Math.min(PREVIEW_SCALES.length - 1, step + 1))
                  }
                  disabled={previewStep >= PREVIEW_SCALES.length - 1}
                  aria-label="A+ larger preview text"
                  className="font-serif-display grid h-11 w-11 place-items-center rounded-full border text-base font-semibold transition active:scale-[0.96] disabled:opacity-40"
                  style={{
                    background: 'var(--surface)',
                    borderColor: 'var(--line)',
                    color: 'var(--ink)',
                  }}
                >
                  A+
                </button>
              </div>
            </div>

            <article className="max-h-[78dvh] overflow-y-auto px-5 pt-6 pb-8 space-y-5">
              <header className="space-y-1.5 text-center">
                <p className="eyebrow">Nine days of prayer</p>
                <h2
                  className="font-serif-display text-2xl font-semibold leading-tight"
                  style={{ color: 'var(--ink)' }}
                >
                  {title.trim() || 'Untitled Novena'}
                </h2>
                {subtitle.trim() ? (
                  <p className="text-xs font-medium" style={{ color: 'var(--ink-soft)' }}>
                    {subtitle.trim()}
                  </p>
                ) : null}
                {whenPrayed.trim() ? (
                  <p className="text-xs" style={{ color: 'var(--muted)' }}>
                    {whenPrayed.trim()}
                  </p>
                ) : null}
              </header>

              {/* 5 + 4 / 3x3 Responsive Day Selector */}
              <div
                role="group"
                aria-label="Preview novena days"
                className="mx-auto flex max-w-[172px] min-[360px]:max-w-[288px] flex-wrap justify-center gap-2"
              >
                {Array.from({ length: 9 }, (_, index) => {
                  const active = index === safePreviewDayIndex;
                  return (
                    <button
                      key={index}
                      type="button"
                      onClick={() => setSelectedPreviewDayIndex(index)}
                      aria-pressed={active}
                      aria-label={`Preview Day ${index + 1}`}
                      className="grid h-11 w-11 min-h-[44px] min-w-[44px] place-items-center rounded-full border text-sm font-semibold transition"
                      style={
                        active
                          ? {
                              background: 'var(--action)',
                              borderColor: 'var(--action)',
                              color: 'var(--action-ink)',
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

              {/* Active Day Reflection Card */}
              <section className="card-surface p-4 space-y-2.5">
                <p className="eyebrow">Day {safePreviewDayIndex + 1} of 9</p>
                <h3
                  className="font-serif-display text-xl font-medium"
                  style={{ color: 'var(--ink)' }}
                >
                  {activePreviewDay.theme.trim() || `Day ${safePreviewDayIndex + 1}`}
                </h3>
                {splitParagraphs(activePreviewDay.text).length > 0 ? (
                  <div className="prayer-text space-y-3">
                    {splitParagraphs(activePreviewDay.text).map((paragraph, index) => (
                      <p
                        key={index}
                        className={isRubricLine(paragraph) ? 'rubric' : undefined}
                      >
                        {paragraph}
                      </p>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs italic" style={{ color: 'var(--muted)' }}>
                    Day {safePreviewDayIndex + 1} reflection will preview here as you type.
                  </p>
                )}
              </section>

              {/* Opening Prayer */}
              <section className="prayer-text space-y-3">
                <div className="space-y-2.5">
                  <h3
                    className="font-serif-display text-lg font-medium"
                    style={{ color: 'var(--ink)' }}
                  >
                    Novena prayer
                  </h3>
                  {openingPreviewLines.length > 0 ? (
                    openingPreviewLines.map((line, index) => (
                      <p key={index} className={isRubricLine(line) ? 'rubric' : undefined}>
                        {line}
                      </p>
                    ))
                  ) : (
                    <p className="text-xs italic" style={{ color: 'var(--muted)' }}>
                      Opening prayer will preview here as you type.
                    </p>
                  )}
                </div>

                {/* Closing Prayer & Invocation */}
                <div className="space-y-2.5 pt-2">
                  <h3
                    className="font-serif-display text-lg font-medium"
                    style={{ color: 'var(--ink)' }}
                  >
                    To finish
                  </h3>
                  {(closingPreviewLines.length > 0
                    ? closingPreviewLines
                    : [DEFAULT_NOVENA_CLOSING]
                  ).map((line, index) => (
                    <p key={index} className={isRubricLine(line) ? 'rubric' : undefined}>
                      {line}
                    </p>
                  ))}
                  {invocation.trim() ? (
                    <p className="pt-1 font-medium">{invocation.trim()}</p>
                  ) : null}
                </div>
              </section>
            </article>
          </div>
        </aside>
      </div>
    </div>
  );
}
