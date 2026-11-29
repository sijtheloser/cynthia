'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type CSSProperties } from 'react';
import {
  deleteDailyPrayerAction,
  saveDailyPrayerAction,
  unpublishDailyPrayerAction,
} from '@/app/admin/prayers/actions';
import { isRubricLine, slugifySaintName } from '@/lib/saints/format';
import {
  DAILY_PRAYER_CATEGORIES,
  DAILY_PRAYER_CATEGORY_META,
  formatPrayerLinesForEditor,
  parsePrayerLinesInput,
  SaveDailyPrayerInputSchema,
  type AdminDailyPrayerEditorRecord,
  type DailyPrayerCategory,
} from '@/lib/saints/prayer-schemas';

const PREVIEW_SCALES = [0.9, 1, 1.15, 1.3] as const;

export interface PrayerFormProps {
  mode: 'create' | 'edit';
  initialPrayer?: AdminDailyPrayerEditorRecord;
}

export function PrayerForm({ mode, initialPrayer }: PrayerFormProps) {
  const router = useRouter();
  const prayerId = initialPrayer?.id;

  const [title, setTitle] = useState(initialPrayer?.title ?? '');
  const [slug, setSlug] = useState(initialPrayer?.slug ?? '');
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(() =>
    Boolean(
      mode === 'edit' &&
        initialPrayer &&
        initialPrayer.slug !== slugifySaintName(initialPrayer.title),
    ),
  );
  const [category, setCategory] = useState<DailyPrayerCategory>(
    initialPrayer?.category ?? 'morning',
  );
  const [kind, setKind] = useState(initialPrayer?.kind ?? 'Traditional');
  const [sortOrderInput, setSortOrderInput] = useState(
    String(initialPrayer?.sort_order ?? 0),
  );
  const [note, setNote] = useState(initialPrayer?.note ?? '');
  const [textInput, setTextInput] = useState(() =>
    formatPrayerLinesForEditor(initialPrayer?.text ?? []),
  );

  const [currentStatus, setCurrentStatus] = useState<'draft' | 'published'>(
    initialPrayer?.status ?? 'draft',
  );
  const [publishedAt, setPublishedAt] = useState<string | null>(
    initialPrayer?.published_at ?? null,
  );

  const [mobilePane, setMobilePane] = useState<'edit' | 'preview'>('edit');
  const [previewStep, setPreviewStep] = useState<number>(1);
  const [savingTarget, setSavingTarget] = useState<'draft' | 'published' | null>(null);
  const [unpublishing, setUnpublishing] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const isSlugLocked = publishedAt !== null;
  const isBusy = savingTarget !== null || unpublishing || deleting;
  const previewLines = parsePrayerLinesInput(textInput);
  const trimmedNote = note.trim();
  const previewScale = PREVIEW_SCALES[previewStep] ?? 1;
  const previewContainerStyle: CSSProperties & { '--reader-scale': string } = {
    background: 'var(--bg)',
    borderColor: 'var(--line)',
    boxShadow: 'var(--shadow)',
    '--reader-scale': String(previewScale),
  };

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

    const effectiveSlug =
      isSlugLocked && initialPrayer
        ? initialPrayer.slug
        : slug.trim() || (!slugManuallyEdited ? slugifySaintName(title) || 'prayer' : '');

    const candidate = {
      ...(prayerId ? { id: prayerId } : {}),
      slug: effectiveSlug,
      title,
      category,
      kind,
      note: trimmedNote || null,
      sortOrder: parsedSortOrder,
      status: targetStatus,
      text: parsePrayerLinesInput(textInput),
    };

    const validated = SaveDailyPrayerInputSchema.safeParse(candidate);
    if (!validated.success) {
      setErrorMessage(
        validated.error.issues[0]?.message ?? 'Please review the prayer fields and try again.',
      );
      return;
    }

    setSavingTarget(targetStatus);
    try {
      const result = await saveDailyPrayerAction(validated.data);
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }

      if (mode === 'create') {
        router.push(`/admin/prayers/${result.id}`);
        router.refresh();
        return;
      }

      setCurrentStatus(result.status);
      setSlug(result.slug);
      if (result.status === 'published' && publishedAt === null) {
        setPublishedAt(new Date().toISOString());
      }
      setStatusMessage(
        result.status === 'published' ? 'Published prayer changes saved.' : 'Draft saved.',
      );
      router.refresh();
    } catch {
      setErrorMessage('Could not save prayer. Please try again.');
    } finally {
      setSavingTarget(null);
    }
  }

  async function handleUnpublish() {
    if (!prayerId || isBusy) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setUnpublishing(true);

    try {
      const result = await unpublishDailyPrayerAction({ id: prayerId });
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }

      setCurrentStatus('draft');
      setStatusMessage('Prayer unpublished and moved to drafts.');
      router.refresh();
    } catch {
      setErrorMessage('Could not unpublish prayer. Please try again.');
    } finally {
      setUnpublishing(false);
    }
  }

  async function handleConfirmDelete() {
    if (!prayerId || isBusy) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setDeleting(true);

    try {
      const result = await deleteDailyPrayerAction({ id: prayerId });
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }

      router.push('/admin/prayers');
      router.refresh();
    } catch {
      setErrorMessage('Could not delete prayer. Please try again.');
    } finally {
      setDeleting(false);
    }
  }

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
          aria-label="Daily prayer details"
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
                    href={`/prayers/${slug}`}
                    className="inline-flex min-h-[44px] items-center px-2 text-xs font-semibold underline-offset-4 hover:underline"
                    style={{ color: 'var(--action-outline)' }}
                  >
                    Open in Reader
                  </Link>
                ) : null}
              </div>

              <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                /prayers/{slug || 'prayer'}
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
                  htmlFor="prayer-title"
                  className="block text-sm font-semibold"
                  style={{ color: 'var(--ink)' }}
                >
                  Title
                </label>
                <input
                  id="prayer-title"
                  type="text"
                  value={title}
                  onChange={(event) => handleTitleChange(event.target.value)}
                  maxLength={160}
                  placeholder="e.g., Morning Offering"
                  className="min-h-[44px] w-full rounded-2xl border px-4 text-sm"
                  style={{
                    background: 'var(--surface-2)',
                    borderColor: 'var(--line)',
                    color: 'var(--ink)',
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="prayer-slug"
                  className="block text-sm font-semibold"
                  style={{ color: 'var(--ink)' }}
                >
                  URL Slug
                </label>
                <input
                  id="prayer-slug"
                  type="text"
                  value={slug}
                  readOnly={isSlugLocked}
                  aria-readonly={isSlugLocked ? 'true' : undefined}
                  onChange={(event) => handleSlugChange(event.target.value)}
                  placeholder="morning-offering"
                  className="min-h-[44px] w-full rounded-2xl border px-4 text-sm read-only:opacity-75"
                  style={{
                    background: 'var(--surface-2)',
                    borderColor: 'var(--line)',
                    color: 'var(--ink)',
                  }}
                />
                {isSlugLocked ? (
                  <p className="text-xs font-medium" style={{ color: 'var(--gold-ink)' }}>
                    Slug locked after first publish so shared prayer links (/prayers/{slug}) never
                    break.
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
                    htmlFor="prayer-category"
                    className="block text-sm font-semibold"
                    style={{ color: 'var(--ink)' }}
                  >
                    Category
                  </label>
                  <select
                    id="prayer-category"
                    value={category}
                    onChange={(event) => setCategory(event.target.value as DailyPrayerCategory)}
                    className="min-h-[44px] w-full rounded-2xl border px-3.5 text-sm"
                    style={{
                      background: 'var(--surface-2)',
                      borderColor: 'var(--line)',
                      color: 'var(--ink)',
                    }}
                  >
                    {DAILY_PRAYER_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {DAILY_PRAYER_CATEGORY_META[cat].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="prayer-sort-order"
                    className="block text-sm font-semibold"
                    style={{ color: 'var(--ink)' }}
                  >
                    Sort Order
                  </label>
                  <input
                    id="prayer-sort-order"
                    type="number"
                    step={1}
                    min={-9999}
                    max={9999}
                    value={sortOrderInput}
                    onChange={(event) => setSortOrderInput(event.target.value)}
                    className="min-h-[44px] w-full rounded-2xl border px-4 text-sm"
                    style={{
                      background: 'var(--surface-2)',
                      borderColor: 'var(--line)',
                      color: 'var(--ink)',
                    }}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="prayer-kind"
                  className="block text-sm font-semibold"
                  style={{ color: 'var(--ink)' }}
                >
                  Kind / Attribution
                </label>
                <input
                  id="prayer-kind"
                  type="text"
                  value={kind}
                  onChange={(event) => setKind(event.target.value)}
                  maxLength={80}
                  placeholder="Traditional"
                  className="min-h-[44px] w-full rounded-2xl border px-4 text-sm"
                  style={{
                    background: 'var(--surface-2)',
                    borderColor: 'var(--line)',
                    color: 'var(--ink)',
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="prayer-note"
                  className="block text-sm font-semibold"
                  style={{ color: 'var(--ink)' }}
                >
                  Note (Optional)
                </label>
                <input
                  id="prayer-note"
                  type="text"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  maxLength={300}
                  placeholder="e.g., Traditionally prayed at morning, noon, and evening."
                  className="min-h-[44px] w-full rounded-2xl border px-4 text-sm"
                  style={{
                    background: 'var(--surface-2)',
                    borderColor: 'var(--line)',
                    color: 'var(--ink)',
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="prayer-text"
                  className="block text-sm font-semibold"
                  style={{ color: 'var(--ink)' }}
                >
                  Prayer Text
                </label>
                <textarea
                  id="prayer-text"
                  rows={10}
                  value={textInput}
                  onChange={(event) => setTextInput(event.target.value)}
                  placeholder="Enter one verse or paragraph per line…"
                  className="w-full rounded-2xl border px-4 py-3 text-sm leading-relaxed"
                  style={{
                    background: 'var(--surface-2)',
                    borderColor: 'var(--line)',
                    color: 'var(--ink)',
                  }}
                />
                <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                  Write one verse or paragraph per line. Wrap rubrics in parentheses like{' '}
                  <code>(Kneel)</code> or <code>(Let us pray.)</code> to style them in italic
                  rubric type; spoken lines such as &ldquo;Pray for us&rdquo; stay standard prayer
                  text.
                </p>
              </div>
            </div>

            {/* Action Bar */}
            <div
              className="flex flex-wrap items-center gap-3 border-t pt-4"
              style={{ borderColor: 'var(--line)' }}
            >
              {currentStatus === 'draft' ? (
                <>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleSave('draft')}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-5 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-50"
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
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full px-5 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-50"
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
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full px-5 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-50"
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
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-5 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-50"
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

              {prayerId && !showDeleteConfirm ? (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setShowDeleteConfirm(true)}
                  className="ml-auto inline-flex min-h-[44px] items-center justify-center rounded-full border px-4 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-50"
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

            {prayerId && showDeleteConfirm ? (
              <div
                className="flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between"
                style={{
                  background: 'var(--gold-soft)',
                  borderColor: 'var(--gold-ui)',
                }}
              >
                <p className="text-sm font-medium" style={{ color: 'var(--ink)' }}>
                  Delete this prayer permanently?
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
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full px-4 text-sm font-semibold"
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
          </div>
        </section>

        {/* Live 390px Mobile Reader Preview Pane */}
        <aside
          aria-label="Live mobile reader preview"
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
            data-testid="prayer-live-preview"
            className="mx-auto w-full max-w-[390px] overflow-hidden rounded-[28px] border"
            style={previewContainerStyle}
          >
            {/* Preview Top Bar mirroring PrayerReader */}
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

            <article className="px-5 pt-6 pb-8 space-y-6">
              <header className="space-y-2.5 text-center">
                <p className="eyebrow">{DAILY_PRAYER_CATEGORY_META[category].eyebrow}</p>
                <h2
                  className="font-serif-display text-3xl font-semibold leading-tight"
                  style={{ color: 'var(--ink)' }}
                >
                  {title.trim() || 'Untitled Prayer'}
                </h2>
                <p className="text-sm font-medium" style={{ color: 'var(--muted)' }}>
                  {kind.trim() || 'Traditional'}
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

              {previewLines.length > 0 ? (
                <div className="prayer-text space-y-4">
                  {previewLines.map((line, index) => (
                    <p key={index} className={isRubricLine(line) ? 'rubric' : undefined}>
                      {line}
                    </p>
                  ))}
                </div>
              ) : (
                <p
                  className="rounded-2xl border px-4 py-3 text-center text-sm italic"
                  style={{
                    background: 'var(--surface)',
                    borderColor: 'var(--line)',
                    color: 'var(--muted)',
                  }}
                >
                  Prayer text will preview here as you type.
                </p>
              )}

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
            </article>
          </div>
        </aside>
      </div>
    </div>
  );
}
