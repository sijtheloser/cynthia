'use client';

import { useDeferredValue, useId, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  deleteSaintAction,
  saveSaintAction,
  unpublishSaintAction,
} from '@/app/admin/saints/actions';
import { FocalPointPicker } from '@/components/admin/FocalPointPicker';
import {
  MobileSaintPreview,
  type MobileSaintPreviewData,
} from '@/components/admin/MobileSaintPreview';
import { slugifySaintName } from '@/lib/saints/format';
import {
  DEFAULT_NOVENA_CLOSING,
  MAX_DAYS_BY_MONTH,
  deduplicatePrayerSlugs,
  formatZodActionError,
  SaveSaintInputSchema,
  type SaintNovenaInput,
  type SaintPrayerInput,
} from '@/lib/saints/schemas';

const MONTH_OPTIONS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
] as const;

export interface InitialSaintEditorData {
  id: string;
  slug: string;
  status: 'draft' | 'published';
  publishedAt: string | null;
  name: string;
  subtitle: string | null;
  feastMonth: number;
  feastDay: number;
  rank: string | null;
  lived: string | null;
  patronOf: string[];
  honours: string | null;
  teaser: string | null;
  background: string;
  life: string[];
  messageQuote: string | null;
  messageSource: string | null;
  messageText: string | null;
  portraitPath: string | null;
  portraitAlt: string;
  portraitCredit: string | null;
  portraitPosX: number;
  portraitPosY: number;
  tintPrimary: string;
  tintSecondary: string;
  sourceUrl: string | null;
  prayers: SaintPrayerInput[];
  novena: SaintNovenaInput | null;
}

export interface SaintFormProps {
  mode: 'create' | 'edit';
  initialSaint?: InitialSaintEditorData;
}

interface PrayerDraftItem {
  localKey: string;
  slug: string;
  slugManuallyEdited: boolean;
  title: string;
  kind: string;
  note: string;
  textRaw: string;
}

interface NovenaDraftState {
  title: string;
  whenPrayed: string;
  openingRaw: string;
  closingRaw: string;
  invocation: string;
  days: Array<{ theme: string; text: string }>;
}

function splitParagraphs(raw: string): string[] {
  return raw
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

function parsePatronOfText(raw: string): string[] {
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function createEmptyNovenaState(saintName: string): NovenaDraftState {
  const cleanName = saintName.trim() || 'this Saint';
  return {
    title: `Novena to ${cleanName}`,
    whenPrayed: '',
    openingRaw: '',
    closingRaw: DEFAULT_NOVENA_CLOSING,
    invocation: `${cleanName}, pray for us.`,
    days: Array.from({ length: 9 }, () => ({ theme: '', text: '' })),
  };
}

function toNovenaDraftState(
  novena: SaintNovenaInput | null | undefined,
  saintName: string,
): NovenaDraftState {
  if (!novena) {
    return createEmptyNovenaState(saintName);
  }
  return {
    title: novena.title,
    whenPrayed: novena.whenPrayed ?? '',
    openingRaw: novena.opening.join('\n\n'),
    closingRaw: novena.closing.length > 0 ? novena.closing.join('\n\n') : DEFAULT_NOVENA_CLOSING,
    invocation: novena.invocation,
    days: Array.from({ length: 9 }, (_, index) => ({
      theme: novena.days[index]?.theme ?? '',
      text: novena.days[index]?.text ?? '',
    })),
  };
}

function toInitialPrayers(prayers: SaintPrayerInput[] | undefined): PrayerDraftItem[] {
  if (!prayers) return [];
  return prayers.map((prayer, index) => ({
    localKey: `prayer-${index}-${prayer.slug}`,
    slug: prayer.slug,
    slugManuallyEdited: prayer.slug !== slugifySaintName(prayer.title),
    title: prayer.title,
    kind: prayer.kind || 'Prayer',
    note: prayer.note ?? '',
    textRaw: prayer.text.join('\n\n'),
  }));
}

export function SaintForm({ mode, initialSaint }: SaintFormProps) {
  const router = useRouter();
  const baseId = useId();

  const [saintId] = useState<string | undefined>(initialSaint?.id);
  const [status, setStatus] = useState<'draft' | 'published'>(initialSaint?.status ?? 'draft');
  const [publishedAt, setPublishedAt] = useState<string | null>(initialSaint?.publishedAt ?? null);
  const isSlugLocked = Boolean(publishedAt);

  const [name, setName] = useState<string>(initialSaint?.name ?? '');
  const [slug, setSlug] = useState<string>(initialSaint?.slug ?? '');
  const [slugManuallyEdited, setSlugManuallyEdited] = useState<boolean>(() =>
    initialSaint ? initialSaint.slug !== slugifySaintName(initialSaint.name) : false,
  );

  const [feastMonth, setFeastMonth] = useState<number>(initialSaint?.feastMonth ?? 1);
  const [feastDay, setFeastDay] = useState<number>(initialSaint?.feastDay ?? 1);

  const [portraitPath, setPortraitPath] = useState<string | null>(
    initialSaint?.portraitPath ?? null,
  );
  const [portraitAlt, setPortraitAlt] = useState<string>(initialSaint?.portraitAlt ?? '');
  const [portraitPosX, setPortraitPosX] = useState<number>(initialSaint?.portraitPosX ?? 50);
  const [portraitPosY, setPortraitPosY] = useState<number>(initialSaint?.portraitPosY ?? 20);
  const [tintPrimary, setTintPrimary] = useState<string>(
    initialSaint?.tintPrimary ?? '#0a2a59',
  );
  const [tintSecondary, setTintSecondary] = useState<string>(
    initialSaint?.tintSecondary ?? '#1c4478',
  );

  const [background, setBackground] = useState<string>(initialSaint?.background ?? '');
  const [lifeRaw, setLifeRaw] = useState<string>(initialSaint?.life.join('\n\n') ?? '');

  // Optional Identity & Patronage
  const [subtitle, setSubtitle] = useState<string>(initialSaint?.subtitle ?? '');
  const [rank, setRank] = useState<string>(initialSaint?.rank ?? '');
  const [lived, setLived] = useState<string>(initialSaint?.lived ?? '');
  const [patronOfText, setPatronOfText] = useState<string>(
    initialSaint?.patronOf.join(', ') ?? '',
  );
  const [honours, setHonours] = useState<string>(initialSaint?.honours ?? '');
  const [teaser, setTeaser] = useState<string>(initialSaint?.teaser ?? '');

  // Optional Message & Quote
  const [messageQuote, setMessageQuote] = useState<string>(initialSaint?.messageQuote ?? '');
  const [messageSource, setMessageSource] = useState<string>(initialSaint?.messageSource ?? '');
  const [messageText, setMessageText] = useState<string>(initialSaint?.messageText ?? '');

  // Optional Prayers (0..N)
  const [prayers, setPrayers] = useState<PrayerDraftItem[]>(() =>
    toInitialPrayers(initialSaint?.prayers),
  );
  const [prayerCounter, setPrayerCounter] = useState<number>(() =>
    initialSaint?.prayers.length ?? 0,
  );

  // Optional 9-Day Novena (0..1)
  const [novenaEnabled, setNovenaEnabled] = useState<boolean>(() =>
    Boolean(initialSaint?.novena),
  );
  const [novenaState, setNovenaState] = useState<NovenaDraftState>(() =>
    toNovenaDraftState(initialSaint?.novena, initialSaint?.name ?? ''),
  );

  // Optional Credits & Source
  const [portraitCredit, setPortraitCredit] = useState<string>(
    initialSaint?.portraitCredit ?? '',
  );
  const [sourceUrl, setSourceUrl] = useState<string>(initialSaint?.sourceUrl ?? '');

  // Mobile toggle & action states
  const [mobilePane, setMobilePane] = useState<'edit' | 'preview'>('edit');
  const [busyAction, setBusyAction] = useState<
    'draft' | 'publish' | 'unpublish' | 'delete' | null
  >(null);
  const [confirmingDelete, setConfirmingDelete] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const maxFeastDay = MAX_DAYS_BY_MONTH[feastMonth - 1] ?? 31;
  const clampedFeastDay = Math.min(feastDay, maxFeastDay);

  const [identityOpen, setIdentityOpen] = useState<boolean>(() =>
    Boolean(
      initialSaint?.subtitle ||
        initialSaint?.rank ||
        initialSaint?.lived ||
        (initialSaint?.patronOf && initialSaint.patronOf.length > 0) ||
        initialSaint?.honours ||
        initialSaint?.teaser,
    ),
  );
  const [quoteOpen, setQuoteOpen] = useState<boolean>(() =>
    Boolean(
      initialSaint?.messageQuote ||
        initialSaint?.messageSource ||
        initialSaint?.messageText,
    ),
  );
  const [prayersOpen, setPrayersOpen] = useState<boolean>(() =>
    Boolean(initialSaint?.prayers && initialSaint.prayers.length > 0),
  );
  const [novenaOpen, setNovenaOpen] = useState<boolean>(() =>
    Boolean(initialSaint?.novena),
  );
  const [creditsOpen, setCreditsOpen] = useState<boolean>(() =>
    Boolean(initialSaint?.portraitCredit || initialSaint?.sourceUrl),
  );

  function handleNameChange(nextName: string) {
    setName(nextName);
    if (!isSlugLocked && !slugManuallyEdited) {
      setSlug(slugifySaintName(nextName));
    }
  }

  function handleSlugChange(nextSlug: string) {
    if (isSlugLocked) return;
    setSlugManuallyEdited(true);
    setSlug(nextSlug);
  }

  function handleSlugBlur() {
    if (isSlugLocked) return;
    const cleaned = slugifySaintName(slug) || slugifySaintName(name);
    setSlug(cleaned);
  }

  function handleMonthChange(nextMonth: number) {
    setFeastMonth(nextMonth);
    const nextMaxDay = MAX_DAYS_BY_MONTH[nextMonth - 1] ?? 31;
    if (feastDay > nextMaxDay) {
      setFeastDay(nextMaxDay);
    }
  }

  function addPrayer() {
    const nextIndex = prayerCounter + 1;
    setPrayerCounter(nextIndex);
    setPrayers((prev) => [
      ...prev,
      {
        localKey: `prayer-new-${nextIndex}`,
        slug: '',
        slugManuallyEdited: false,
        title: '',
        kind: 'Prayer',
        note: '',
        textRaw: '',
      },
    ]);
  }

  function updatePrayer(index: number, patch: Partial<PrayerDraftItem>) {
    setPrayers((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        const updated = { ...item, ...patch };
        if (patch.title !== undefined && !updated.slugManuallyEdited) {
          updated.slug = slugifySaintName(patch.title);
        }
        return updated;
      }),
    );
  }

  function movePrayer(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= prayers.length) return;
    setPrayers((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      if (moved) {
        next.splice(targetIndex, 0, moved);
      }
      return next;
    });
  }

  function removePrayer(index: number) {
    setPrayers((prev) => prev.filter((_, idx) => idx !== index));
  }

  function toggleNovena() {
    if (novenaEnabled) {
      setNovenaEnabled(false);
    } else {
      setNovenaState((prev) => {
        const hasAnyContent =
          prev.openingRaw.trim() ||
          prev.invocation.trim() ||
          prev.days.some((d) => d.theme.trim() || d.text.trim());
        return hasAnyContent ? prev : createEmptyNovenaState(name);
      });
      setNovenaEnabled(true);
    }
  }

  function updateNovenaDay(dayIndex: number, patch: { theme?: string; text?: string }) {
    setNovenaState((prev) => ({
      ...prev,
      days: prev.days.map((day, idx) => (idx === dayIndex ? { ...day, ...patch } : day)),
    }));
  }

  const normalizedPrayers = useMemo<SaintPrayerInput[]>(() => {
    const rawItems = prayers.map((item, index) => ({
      slug: item.slug.trim() || slugifySaintName(item.title) || `prayer-${index + 1}`,
      title: item.title.trim(),
      kind: item.kind.trim() || 'Prayer',
      note: item.note.trim() || null,
      text: splitParagraphs(item.textRaw),
    }));
    return deduplicatePrayerSlugs(rawItems);
  }, [prayers]);

  const normalizedNovena = useMemo<SaintNovenaInput | null>(() => {
    if (!novenaEnabled) return null;
    const closingLines = splitParagraphs(novenaState.closingRaw);
    return {
      title: novenaState.title.trim(),
      whenPrayed: novenaState.whenPrayed.trim() || null,
      opening: splitParagraphs(novenaState.openingRaw),
      closing: closingLines.length > 0 ? closingLines : [DEFAULT_NOVENA_CLOSING],
      invocation: novenaState.invocation.trim(),
      days: novenaState.days.map((day) => ({
        theme: day.theme.trim(),
        text: day.text.trim(),
      })),
    };
  }, [novenaEnabled, novenaState]);

  const previewData = useMemo<MobileSaintPreviewData>(
    () => ({
      slug: isSlugLocked ? slug : slugifySaintName(slug) || slugifySaintName(name) || 'saint',
      name,
      subtitle: subtitle.trim() || null,
      feastMonth,
      feastDay: clampedFeastDay,
      rank: rank.trim() || null,
      lived: lived.trim() || null,
      patronOf: parsePatronOfText(patronOfText),
      honours: honours.trim() || null,
      background,
      life: splitParagraphs(lifeRaw),
      messageQuote: messageQuote.trim() || null,
      messageSource: messageSource.trim() || null,
      messageText: messageText.trim() || null,
      portraitPath,
      portraitAlt,
      portraitCredit: portraitCredit.trim() || null,
      portraitPosX,
      portraitPosY,
      tintPrimary,
      tintSecondary,
      sourceUrl: sourceUrl.trim() || null,
      status,
      prayers: normalizedPrayers,
      novena: normalizedNovena,
    }),
    [
      isSlugLocked,
      slug,
      name,
      subtitle,
      feastMonth,
      clampedFeastDay,
      rank,
      lived,
      patronOfText,
      honours,
      background,
      lifeRaw,
      messageQuote,
      messageSource,
      messageText,
      portraitPath,
      portraitAlt,
      portraitCredit,
      portraitPosX,
      portraitPosY,
      tintPrimary,
      tintSecondary,
      sourceUrl,
      status,
      normalizedPrayers,
      normalizedNovena,
    ],
  );
  const deferredPreviewData = useDeferredValue(previewData);

  async function handleSave(targetStatus: 'draft' | 'published') {
    if (busyAction) return;
    setErrorMessage(null);
    setStatusMessage(null);

    const effectiveSlug = isSlugLocked
      ? slug
      : slugifySaintName(slug) || slugifySaintName(name) || 'saint';

    const candidatePayload = {
      ...(saintId ? { id: saintId } : {}),
      slug: effectiveSlug,
      status: targetStatus,
      name,
      subtitle: subtitle.trim() || null,
      feastMonth,
      feastDay: clampedFeastDay,
      rank: rank.trim() || null,
      lived: lived.trim() || null,
      patronOf: parsePatronOfText(patronOfText),
      honours: honours.trim() || null,
      teaser: teaser.trim() || null,
      background,
      life: splitParagraphs(lifeRaw),
      messageQuote: messageQuote.trim() || null,
      messageSource: messageSource.trim() || null,
      messageText: messageText.trim() || null,
      portraitPath,
      portraitAlt,
      portraitCredit: portraitCredit.trim() || null,
      portraitPosX,
      portraitPosY,
      tintPrimary,
      tintSecondary,
      sourceUrl: sourceUrl.trim() || null,
      prayers: normalizedPrayers,
      novena: normalizedNovena,
    };

    const parsed = SaveSaintInputSchema.safeParse(candidatePayload);
    if (!parsed.success) {
      setErrorMessage(formatZodActionError(parsed.error));
      return;
    }

    setBusyAction(targetStatus === 'published' ? 'publish' : 'draft');
    try {
      const result = await saveSaintAction(parsed.data);
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }

      setStatus(result.status);
      setSlug(result.slug);
      if (result.status === 'published' && !publishedAt) {
        setPublishedAt(new Date().toISOString());
      }

      if (mode === 'create') {
        router.push(`/admin/saints/${result.id}`);
        router.refresh();
        return;
      }

      setStatusMessage(
        result.status === 'published'
          ? status === 'published'
            ? 'Published changes saved.'
            : 'Saint published and live for readers.'
          : 'Draft saved.',
      );
      router.refresh();
    } catch {
      setErrorMessage('Could not save saint. Please check your connection and try again.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleUnpublish() {
    if (busyAction || !saintId) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setBusyAction('unpublish');

    try {
      const result = await unpublishSaintAction({ id: saintId });
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }

      setStatus('draft');
      setStatusMessage('Saint unpublished to Draft. Its original publish date and URL slug are preserved.');
      router.refresh();
    } catch {
      setErrorMessage('Could not unpublish saint. Please try again.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleConfirmDelete() {
    if (busyAction || !saintId) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setBusyAction('delete');

    try {
      const result = await deleteSaintAction({ id: saintId });
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }

      router.push('/admin/saints');
      router.refresh();
    } catch {
      setErrorMessage('Could not delete saint. Please try again.');
    } finally {
      setBusyAction(null);
    }
  }

  const inputStyle = {
    background: 'var(--surface-2)',
    borderColor: 'var(--line)',
    color: 'var(--ink)',
  };

  return (
    <div className="space-y-4">
      {/* Sticky Mobile Toggle (< 960px) */}
      <div
        role="tablist"
        aria-label="Editor view"
        className="sticky top-2 z-20 grid grid-cols-2 gap-1.5 rounded-2xl border p-1.5 shadow-[var(--shadow-sm)] min-[960px]:hidden"
        style={{
          background: 'var(--surface)',
          borderColor: 'var(--line)',
        }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'edit'}
          onClick={() => setMobilePane('edit')}
          className="flex min-h-[44px] items-center justify-center rounded-xl px-3 text-sm font-semibold transition"
          style={
            mobilePane === 'edit'
              ? {
                  background: 'var(--action)',
                  color: 'var(--action-ink)',
                }
              : {
                  color: 'var(--muted)',
                }
          }
        >
          Edit
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'preview'}
          onClick={() => setMobilePane('preview')}
          className="flex min-h-[44px] items-center justify-center rounded-xl px-3 text-sm font-semibold transition"
          style={
            mobilePane === 'preview'
              ? {
                  background: 'var(--action)',
                  color: 'var(--action-ink)',
                }
              : {
                  color: 'var(--muted)',
                }
          }
        >
          Live Preview
        </button>
      </div>

      {/* Responsive Split-Pane (>= 960px side-by-side) */}
      <div className="grid gap-6 min-[960px]:grid-cols-[minmax(0,1fr)_390px] min-[960px]:items-start">
        <div
          data-testid="saint-editor-pane"
          className={`space-y-5 ${mobilePane === 'edit' ? 'block' : 'hidden min-[960px]:block'}`}
        >
          {/* Required Publish Details */}
          <section className="card-surface p-5 space-y-5" aria-label="Required saint details">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <p className="eyebrow">Required to Publish</p>
                <h2
                  className="font-serif-display text-2xl font-medium"
                  style={{ color: 'var(--ink)' }}
                >
                  Name, Feast &amp; Story
                </h2>
              </div>
              <span
                className="rounded-full px-3 py-1 text-xs font-semibold"
                style={{
                  background: status === 'draft' ? 'var(--gold-soft)' : 'var(--surface-2)',
                  color: status === 'draft' ? 'var(--gold-ink)' : 'var(--ink)',
                }}
              >
                {status === 'draft' ? 'Draft' : 'Published'}
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor={`${baseId}-name`}
                  className="block text-sm font-semibold"
                  style={{ color: 'var(--ink)' }}
                >
                  Saint Name
                </label>
                <input
                  id={`${baseId}-name`}
                  type="text"
                  value={name}
                  onChange={(event) => handleNameChange(event.target.value)}
                  maxLength={120}
                  placeholder="e.g. Saint Thérèse of Lisieux"
                  className="min-h-[44px] w-full rounded-2xl border px-3.5 py-2.5 text-sm outline-none transition"
                  style={inputStyle}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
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
                  onChange={(event) => handleSlugChange(event.target.value)}
                  onBlur={handleSlugBlur}
                  maxLength={120}
                  placeholder="saint-therese-of-lisieux"
                  className="min-h-[44px] w-full rounded-2xl border px-3.5 py-2.5 text-sm outline-none transition read-only:opacity-75"
                  style={inputStyle}
                />
                <p className="text-xs" style={{ color: 'var(--muted)' }}>
                  {isSlugLocked
                    ? 'URL slug is locked after first publish so shared WhatsApp links never break.'
                    : 'Auto-generated from name with accents stripped. Duplicate slugs get a -2 suffix on save.'}
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={`${baseId}-feast-month`}
                  className="block text-sm font-semibold"
                  style={{ color: 'var(--ink)' }}
                >
                  Feast Month
                </label>
                <select
                  id={`${baseId}-feast-month`}
                  value={feastMonth}
                  onChange={(event) => handleMonthChange(Number(event.target.value))}
                  className="min-h-[44px] w-full rounded-2xl border px-3.5 py-2.5 text-sm outline-none transition"
                  style={inputStyle}
                >
                  {MONTH_OPTIONS.map((month) => (
                    <option key={month.value} value={month.value}>
                      {month.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={`${baseId}-feast-day`}
                  className="block text-sm font-semibold"
                  style={{ color: 'var(--ink)' }}
                >
                  Feast Day
                </label>
                <select
                  id={`${baseId}-feast-day`}
                  value={clampedFeastDay}
                  onChange={(event) => setFeastDay(Number(event.target.value))}
                  className="min-h-[44px] w-full rounded-2xl border px-3.5 py-2.5 text-sm outline-none transition"
                  style={inputStyle}
                >
                  {Array.from({ length: maxFeastDay }, (_, index) => index + 1).map((day) => (
                    <option key={day} value={day}>
                      {day}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2 border-t pt-4" style={{ borderColor: 'var(--line)' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                  Portrait Photo &amp; Focal Point
                </p>
                <span
                  className="rounded-full px-2.5 py-0.5 text-xs font-medium"
                  style={{
                    background: 'var(--surface-2)',
                    color: 'var(--muted)',
                  }}
                >
                  Recommended · Optional to publish
                </span>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                Portraits are recommended, but optional for publishing — when omitted, SAINTLY
                displays a Marian monogram hero cleanly in live preview and the reader.
              </p>
              <FocalPointPicker
                name={name}
                portraitPath={portraitPath}
                portraitAlt={portraitAlt}
                posX={portraitPosX}
                posY={portraitPosY}
                tintPrimary={tintPrimary}
                tintSecondary={tintSecondary}
                onFocalPointChange={({ posX, posY }) => {
                  setPortraitPosX(posX);
                  setPortraitPosY(posY);
                }}
                onPortraitUploaded={({
                  portraitPath: uploadedPath,
                  tintPrimary: nextPrimary,
                  tintSecondary: nextSecondary,
                }) => {
                  setPortraitPath(uploadedPath);
                  setTintPrimary(nextPrimary);
                  setTintSecondary(nextSecondary);
                }}
                onPortraitRemoved={() => {
                  setPortraitPath(null);
                  setTintPrimary('#0a2a59');
                  setTintSecondary('#1c4478');
                  setPortraitPosX(50);
                  setPortraitPosY(20);
                }}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={`${baseId}-portrait-alt`}
                className="block text-sm font-semibold"
                style={{ color: 'var(--ink)' }}
              >
                Portrait Alt Text
              </label>
              <input
                id={`${baseId}-portrait-alt`}
                type="text"
                value={portraitAlt}
                onChange={(event) => setPortraitAlt(event.target.value)}
                maxLength={240}
                placeholder="Describe the painting or photograph for screen readers"
                className="min-h-[44px] w-full rounded-2xl border px-3.5 py-2.5 text-sm outline-none transition"
                style={inputStyle}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={`${baseId}-background`}
                className="block text-sm font-semibold"
                style={{ color: 'var(--ink)' }}
              >
                Background Story (Who was {name.trim() || 'this saint'}?)
              </label>
              <textarea
                id={`${baseId}-background`}
                value={background}
                onChange={(event) => setBackground(event.target.value)}
                rows={5}
                placeholder="Introduce who the saint was and why the Church remembers them..."
                className="w-full rounded-2xl border px-3.5 py-2.5 text-sm leading-relaxed outline-none transition"
                style={inputStyle}
              />
              <p className="text-xs" style={{ color: 'var(--muted)' }}>
                Required before publishing (at least 20 characters). Separate paragraphs with a blank line.
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={`${baseId}-life`}
                className="block text-sm font-semibold"
                style={{ color: 'var(--ink)' }}
              >
                Their Life (Paragraphs)
              </label>
              <textarea
                id={`${baseId}-life`}
                value={lifeRaw}
                onChange={(event) => setLifeRaw(event.target.value)}
                rows={7}
                placeholder="Write their story in clear paragraphs separated by a blank line..."
                className="w-full rounded-2xl border px-3.5 py-2.5 text-sm leading-relaxed outline-none transition"
                style={inputStyle}
              />
              <p className="text-xs" style={{ color: 'var(--muted)' }}>
                At least one paragraph is required before publishing. Separate paragraphs with a blank line.
              </p>
            </div>
          </section>

          {/* Optional Card 1: Identity & Patronage */}
          <details
            className="card-surface p-5"
            open={identityOpen}
            onToggle={(event) => setIdentityOpen(event.currentTarget.open)}
          >
            <summary
              className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 text-base font-semibold list-none"
              style={{ color: 'var(--ink)' }}
            >
              <span>Identity &amp; Patronage (Optional)</span>
              <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                Subtitle, Rank, Lived, Patron of
              </span>
            </summary>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor={`${baseId}-subtitle`}
                  className="block text-sm font-semibold"
                  style={{ color: 'var(--ink)' }}
                >
                  Subtitle
                </label>
                <input
                  id={`${baseId}-subtitle`}
                  type="text"
                  value={subtitle}
                  onChange={(event) => setSubtitle(event.target.value)}
                  maxLength={180}
                  placeholder="e.g. Carmelite Nun & Doctor of the Church"
                  className="min-h-[44px] w-full rounded-2xl border px-3.5 py-2.5 text-sm outline-none transition"
                  style={inputStyle}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={`${baseId}-rank`}
                  className="block text-sm font-semibold"
                  style={{ color: 'var(--ink)' }}
                >
                  Feast Rank
                </label>
                <input
                  id={`${baseId}-rank`}
                  type="text"
                  value={rank}
                  onChange={(event) => setRank(event.target.value)}
                  maxLength={60}
                  placeholder="e.g. Memorial, Feast, Solemnity"
                  className="min-h-[44px] w-full rounded-2xl border px-3.5 py-2.5 text-sm outline-none transition"
                  style={inputStyle}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={`${baseId}-lived`}
                  className="block text-sm font-semibold"
                  style={{ color: 'var(--ink)' }}
                >
                  Lived
                </label>
                <input
                  id={`${baseId}-lived`}
                  type="text"
                  value={lived}
                  onChange={(event) => setLived(event.target.value)}
                  maxLength={80}
                  placeholder="e.g. 1873–1897"
                  className="min-h-[44px] w-full rounded-2xl border px-3.5 py-2.5 text-sm outline-none transition"
                  style={inputStyle}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor={`${baseId}-patron-of`}
                  className="block text-sm font-semibold"
                  style={{ color: 'var(--ink)' }}
                >
                  Patron of (comma-separated)
                </label>
                <input
                  id={`${baseId}-patron-of`}
                  type="text"
                  value={patronOfText}
                  onChange={(event) => setPatronOfText(event.target.value)}
                  placeholder="e.g. Missions, Florists, France"
                  className="min-h-[44px] w-full rounded-2xl border px-3.5 py-2.5 text-sm outline-none transition"
                  style={inputStyle}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor={`${baseId}-honours`}
                  className="block text-sm font-semibold"
                  style={{ color: 'var(--ink)' }}
                >
                  Honours / Titles
                </label>
                <input
                  id={`${baseId}-honours`}
                  type="text"
                  value={honours}
                  onChange={(event) => setHonours(event.target.value)}
                  maxLength={180}
                  placeholder="e.g. Doctor of the Church"
                  className="min-h-[44px] w-full rounded-2xl border px-3.5 py-2.5 text-sm outline-none transition"
                  style={inputStyle}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={`${baseId}-teaser`}
                    className="block text-sm font-semibold"
                    style={{ color: 'var(--ink)' }}
                  >
                    Short Card Teaser
                  </label>
                  <span className="text-xs" style={{ color: 'var(--muted)' }}>
                    {teaser.length}/240
                  </span>
                </div>
                <textarea
                  id={`${baseId}-teaser`}
                  value={teaser}
                  onChange={(event) => setTeaser(event.target.value)}
                  maxLength={240}
                  rows={2}
                  placeholder="Optional 1-sentence summary shown on cards and WhatsApp previews"
                  className="w-full rounded-2xl border px-3.5 py-2.5 text-sm leading-relaxed outline-none transition"
                  style={inputStyle}
                />
              </div>
            </div>
          </details>

          {/* Optional Card 2: Message & Quote */}
          <details
            className="card-surface p-5"
            open={quoteOpen}
            onToggle={(event) => setQuoteOpen(event.currentTarget.open)}
          >
            <summary
              className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 text-base font-semibold list-none"
              style={{ color: 'var(--ink)' }}
            >
              <span>Message &amp; Quote (Optional)</span>
              <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                Featured quote card &amp; share image
              </span>
            </summary>

            <div className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor={`${baseId}-message-quote`}
                  className="block text-sm font-semibold"
                  style={{ color: 'var(--ink)' }}
                >
                  Quote
                </label>
                <textarea
                  id={`${baseId}-message-quote`}
                  value={messageQuote}
                  onChange={(event) => setMessageQuote(event.target.value)}
                  rows={3}
                  placeholder="Leave blank to omit the royal-blue quote card"
                  className="w-full rounded-2xl border px-3.5 py-2.5 text-sm leading-relaxed outline-none transition"
                  style={inputStyle}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={`${baseId}-message-source`}
                  className="block text-sm font-semibold"
                  style={{ color: 'var(--ink)' }}
                >
                  Quote Source
                </label>
                <input
                  id={`${baseId}-message-source`}
                  type="text"
                  value={messageSource}
                  onChange={(event) => setMessageSource(event.target.value)}
                  placeholder="e.g. Story of a Soul"
                  className="min-h-[44px] w-full rounded-2xl border px-3.5 py-2.5 text-sm outline-none transition"
                  style={inputStyle}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={`${baseId}-message-text`}
                  className="block text-sm font-semibold"
                  style={{ color: 'var(--ink)' }}
                >
                  Reflection Note
                </label>
                <textarea
                  id={`${baseId}-message-text`}
                  value={messageText}
                  onChange={(event) => setMessageText(event.target.value)}
                  rows={3}
                  placeholder="Optional reflection accompanying the quote"
                  className="w-full rounded-2xl border px-3.5 py-2.5 text-sm leading-relaxed outline-none transition"
                  style={inputStyle}
                />
              </div>
            </div>
          </details>

          {/* Optional Card 3: Saint Prayers */}
          <details
            className="card-surface p-5"
            open={prayersOpen}
            onToggle={(event) => setPrayersOpen(event.currentTarget.open)}
          >
            <summary
              className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 text-base font-semibold list-none"
              style={{ color: 'var(--ink)' }}
            >
              <span>Saint Prayers (Optional)</span>
              <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                {prayers.length === 0
                  ? 'None'
                  : prayers.length === 1
                    ? '1 prayer'
                    : `${prayers.length} prayers`}
              </span>
            </summary>

            <div className="mt-4 space-y-4">
              <p
                className="rounded-2xl border px-3.5 py-2.5 text-xs leading-relaxed"
                style={{
                  background: 'var(--surface-2)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink-soft)',
                }}
              >
                Separate stanzas or lines with a blank line. Wrap rubric directions in
                parentheses like <code>(Pause and name your intention.)</code> — lines
                starting with &ldquo;Pray &rdquo; remain regular prayer text.
              </p>

              {prayers.map((prayer, index) => (
                <div
                  key={prayer.localKey}
                  className="rounded-2xl border p-4 space-y-3"
                  style={{
                    background: 'var(--surface)',
                    borderColor: 'var(--line)',
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="eyebrow">Prayer {index + 1}</p>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => movePrayer(index, -1)}
                        disabled={index === 0}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-3 text-xs font-semibold disabled:opacity-40"
                        style={{
                          background: 'var(--surface-2)',
                          borderColor: 'var(--line)',
                          color: 'var(--ink)',
                        }}
                      >
                        Move up
                      </button>
                      <button
                        type="button"
                        onClick={() => movePrayer(index, 1)}
                        disabled={index === prayers.length - 1}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-3 text-xs font-semibold disabled:opacity-40"
                        style={{
                          background: 'var(--surface-2)',
                          borderColor: 'var(--line)',
                          color: 'var(--ink)',
                        }}
                      >
                        Move down
                      </button>
                      <button
                        type="button"
                        onClick={() => removePrayer(index)}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-3 text-xs font-semibold"
                        style={{
                          background: 'var(--surface)',
                          borderColor: 'var(--line)',
                          color: 'var(--gold-ink)',
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label
                        htmlFor={`${baseId}-prayer-title-${index}`}
                        className="block text-xs font-semibold"
                        style={{ color: 'var(--ink)' }}
                      >
                        Prayer Title
                      </label>
                      <input
                        id={`${baseId}-prayer-title-${index}`}
                        type="text"
                        value={prayer.title}
                        onChange={(event) =>
                          updatePrayer(index, { title: event.target.value })
                        }
                        maxLength={160}
                        placeholder="e.g. Memorare to Saint Joseph"
                        className="min-h-[44px] w-full rounded-2xl border px-3.5 py-2 text-sm outline-none"
                        style={inputStyle}
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor={`${baseId}-prayer-slug-${index}`}
                        className="block text-xs font-semibold"
                        style={{ color: 'var(--ink)' }}
                      >
                        Prayer Slug
                      </label>
                      <input
                        id={`${baseId}-prayer-slug-${index}`}
                        type="text"
                        value={prayer.slug}
                        onChange={(event) =>
                          updatePrayer(index, {
                            slug: event.target.value,
                            slugManuallyEdited: true,
                          })
                        }
                        maxLength={120}
                        placeholder="memorare"
                        className="min-h-[44px] w-full rounded-2xl border px-3.5 py-2 text-sm outline-none"
                        style={inputStyle}
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor={`${baseId}-prayer-kind-${index}`}
                        className="block text-xs font-semibold"
                        style={{ color: 'var(--ink)' }}
                      >
                        Kind / Attribution
                      </label>
                      <input
                        id={`${baseId}-prayer-kind-${index}`}
                        type="text"
                        value={prayer.kind}
                        onChange={(event) =>
                          updatePrayer(index, { kind: event.target.value })
                        }
                        maxLength={80}
                        placeholder="Traditional"
                        className="min-h-[44px] w-full rounded-2xl border px-3.5 py-2 text-sm outline-none"
                        style={inputStyle}
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor={`${baseId}-prayer-note-${index}`}
                        className="block text-xs font-semibold"
                        style={{ color: 'var(--ink)' }}
                      >
                        Optional Note
                      </label>
                      <input
                        id={`${baseId}-prayer-note-${index}`}
                        type="text"
                        value={prayer.note}
                        onChange={(event) =>
                          updatePrayer(index, { note: event.target.value })
                        }
                        maxLength={300}
                        placeholder="When or why this prayer is said"
                        className="min-h-[44px] w-full rounded-2xl border px-3.5 py-2 text-sm outline-none"
                        style={inputStyle}
                      />
                    </div>

                    <div className="space-y-1 sm:col-span-2">
                      <label
                        htmlFor={`${baseId}-prayer-text-${index}`}
                        className="block text-xs font-semibold"
                        style={{ color: 'var(--ink)' }}
                      >
                        Prayer Text
                      </label>
                      <textarea
                        id={`${baseId}-prayer-text-${index}`}
                        value={prayer.textRaw}
                        onChange={(event) =>
                          updatePrayer(index, { textRaw: event.target.value })
                        }
                        rows={5}
                        placeholder="Enter prayer lines separated by blank lines..."
                        className="w-full rounded-2xl border px-3.5 py-2.5 text-sm leading-relaxed outline-none"
                        style={inputStyle}
                      />
                    </div>
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={addPrayer}
                className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-4 text-sm font-semibold transition active:scale-[0.98]"
                style={{
                  background: 'var(--surface-2)',
                  borderColor: 'var(--line)',
                  color: 'var(--action-outline)',
                }}
              >
                + Add Prayer
              </button>
            </div>
          </details>

          {/* Optional Card 4: 9-Day Novena */}
          <details
            className="card-surface p-5"
            open={novenaOpen}
            onToggle={(event) => setNovenaOpen(event.currentTarget.open)}
          >
            <summary
              className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 text-base font-semibold list-none"
              style={{ color: 'var(--ink)' }}
            >
              <span>9-Day Novena (Optional)</span>
              <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                {novenaEnabled ? 'Enabled (9 days)' : 'Not added'}
              </span>
            </summary>

            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs" style={{ color: 'var(--muted)' }}>
                  {novenaEnabled
                    ? 'All 9 daily themes and reflections are required when a novena is enabled.'
                    : 'Leave disabled if this saint does not have a nine-day novena yet.'}
                </p>

                <button
                  type="button"
                  onClick={toggleNovena}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-4 text-sm font-semibold transition active:scale-[0.98]"
                  style={{
                    background: novenaEnabled ? 'var(--surface)' : 'var(--surface-2)',
                    borderColor: 'var(--line)',
                    color: novenaEnabled ? 'var(--gold-ink)' : 'var(--action-outline)',
                  }}
                >
                  {novenaEnabled ? 'Remove 9-Day Novena' : '+ Add 9-Day Novena'}
                </button>
              </div>

              {novenaEnabled ? (
                <div className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label
                        htmlFor={`${baseId}-novena-title`}
                        className="block text-sm font-semibold"
                        style={{ color: 'var(--ink)' }}
                      >
                        Novena Title
                      </label>
                      <input
                        id={`${baseId}-novena-title`}
                        type="text"
                        value={novenaState.title}
                        onChange={(event) =>
                          setNovenaState((prev) => ({ ...prev, title: event.target.value }))
                        }
                        maxLength={160}
                        className="min-h-[44px] w-full rounded-2xl border px-3.5 py-2.5 text-sm outline-none"
                        style={inputStyle}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor={`${baseId}-novena-when`}
                        className="block text-sm font-semibold"
                        style={{ color: 'var(--ink)' }}
                      >
                        When Prayed (Optional)
                      </label>
                      <input
                        id={`${baseId}-novena-when`}
                        type="text"
                        value={novenaState.whenPrayed}
                        onChange={(event) =>
                          setNovenaState((prev) => ({
                            ...prev,
                            whenPrayed: event.target.value,
                          }))
                        }
                        maxLength={180}
                        placeholder="e.g. Traditionally March 10–18, or any nine days"
                        className="min-h-[44px] w-full rounded-2xl border px-3.5 py-2.5 text-sm outline-none"
                        style={inputStyle}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor={`${baseId}-novena-opening`}
                      className="block text-sm font-semibold"
                      style={{ color: 'var(--ink)' }}
                    >
                      Opening Novena Prayer
                    </label>
                    <textarea
                      id={`${baseId}-novena-opening`}
                      value={novenaState.openingRaw}
                      onChange={(event) =>
                        setNovenaState((prev) => ({
                          ...prev,
                          openingRaw: event.target.value,
                        }))
                      }
                      rows={4}
                      placeholder="Separate paragraphs with a blank line. Wrap directions in (parentheses)."
                      className="w-full rounded-2xl border px-3.5 py-2.5 text-sm leading-relaxed outline-none"
                      style={inputStyle}
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label
                        htmlFor={`${baseId}-novena-closing`}
                        className="block text-sm font-semibold"
                        style={{ color: 'var(--ink)' }}
                      >
                        Closing Prayer
                      </label>
                      <textarea
                        id={`${baseId}-novena-closing`}
                        value={novenaState.closingRaw}
                        onChange={(event) =>
                          setNovenaState((prev) => ({
                            ...prev,
                            closingRaw: event.target.value,
                          }))
                        }
                        rows={3}
                        className="w-full rounded-2xl border px-3.5 py-2.5 text-sm leading-relaxed outline-none"
                        style={inputStyle}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor={`${baseId}-novena-invocation`}
                        className="block text-sm font-semibold"
                        style={{ color: 'var(--ink)' }}
                      >
                        Final Invocation
                      </label>
                      <input
                        id={`${baseId}-novena-invocation`}
                        type="text"
                        value={novenaState.invocation}
                        onChange={(event) =>
                          setNovenaState((prev) => ({
                            ...prev,
                            invocation: event.target.value,
                          }))
                        }
                        maxLength={200}
                        placeholder="e.g. Saint Joseph, pray for us."
                        className="min-h-[44px] w-full rounded-2xl border px-3.5 py-2.5 text-sm outline-none"
                        style={inputStyle}
                      />
                    </div>
                  </div>

                  <div className="space-y-3 pt-1">
                    <p className="eyebrow">Days 1 to 9</p>
                    <div className="grid gap-3">
                      {novenaState.days.map((day, dayIndex) => (
                        <div
                          key={dayIndex}
                          className="rounded-2xl border p-3.5 space-y-2"
                          style={{
                            background: 'var(--surface)',
                            borderColor: 'var(--line)',
                          }}
                        >
                          <p className="eyebrow">Day {dayIndex + 1}</p>
                          <div className="space-y-1">
                            <label
                              htmlFor={`${baseId}-novena-day-theme-${dayIndex}`}
                              className="block text-xs font-semibold"
                              style={{ color: 'var(--ink)' }}
                            >
                              Theme
                            </label>
                            <input
                              id={`${baseId}-novena-day-theme-${dayIndex}`}
                              type="text"
                              value={day.theme}
                              onChange={(event) =>
                                updateNovenaDay(dayIndex, { theme: event.target.value })
                              }
                              maxLength={160}
                              placeholder={`Day ${dayIndex + 1} theme`}
                              className="min-h-[44px] w-full rounded-2xl border px-3.5 py-2 text-sm outline-none"
                              style={inputStyle}
                            />
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor={`${baseId}-novena-day-text-${dayIndex}`}
                              className="block text-xs font-semibold"
                              style={{ color: 'var(--ink)' }}
                            >
                              Reflection
                            </label>
                            <textarea
                              id={`${baseId}-novena-day-text-${dayIndex}`}
                              value={day.text}
                              onChange={(event) =>
                                updateNovenaDay(dayIndex, { text: event.target.value })
                              }
                              rows={3}
                              placeholder={`Day ${dayIndex + 1} reflection`}
                              className="w-full rounded-2xl border px-3.5 py-2 text-sm leading-relaxed outline-none"
                              style={inputStyle}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </details>

          {/* Optional Card 5: Credits & Source */}
          <details
            className="card-surface p-5"
            open={creditsOpen}
            onToggle={(event) => setCreditsOpen(event.currentTarget.open)}
          >
            <summary
              className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 text-base font-semibold list-none"
              style={{ color: 'var(--ink)' }}
            >
              <span>Credits &amp; Source (Optional)</span>
              <span className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                Attribution &amp; https:// reference
              </span>
            </summary>

            <div className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor={`${baseId}-portrait-credit`}
                  className="block text-sm font-semibold"
                  style={{ color: 'var(--ink)' }}
                >
                  Portrait Credit
                </label>
                <input
                  id={`${baseId}-portrait-credit`}
                  type="text"
                  value={portraitCredit}
                  onChange={(event) => setPortraitCredit(event.target.value)}
                  placeholder="e.g. Public domain painting via Wikimedia Commons"
                  className="min-h-[44px] w-full rounded-2xl border px-3.5 py-2.5 text-sm outline-none transition"
                  style={inputStyle}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={`${baseId}-source-url`}
                  className="block text-sm font-semibold"
                  style={{ color: 'var(--ink)' }}
                >
                  Biographical Source URL
                </label>
                <input
                  id={`${baseId}-source-url`}
                  type="url"
                  value={sourceUrl}
                  onChange={(event) => setSourceUrl(event.target.value)}
                  placeholder="https://..."
                  className="min-h-[44px] w-full rounded-2xl border px-3.5 py-2.5 text-sm outline-none transition"
                  style={inputStyle}
                />
                <p className="text-xs" style={{ color: 'var(--muted)' }}>
                  Must begin with https:// if provided.
                </p>
              </div>
            </div>
          </details>

          {/* Action Bar & Status */}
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
              <button
                type="button"
                onClick={() => void handleSave('draft')}
                disabled={busyAction !== null}
                className="inline-flex min-h-[48px] items-center justify-center rounded-full border px-5 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-50"
                style={{
                  background: 'var(--surface)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              >
                {busyAction === 'draft' ? 'Saving Draft…' : 'Save Draft'}
              </button>

              <button
                type="button"
                onClick={() => void handleSave('published')}
                disabled={busyAction !== null}
                className="inline-flex min-h-[48px] items-center justify-center rounded-full px-6 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-50"
                style={{
                  background: 'var(--action)',
                  color: 'var(--action-ink)',
                }}
              >
                {busyAction === 'publish'
                  ? status === 'published'
                    ? 'Saving Changes…'
                    : 'Publishing…'
                  : status === 'published'
                    ? 'Save Published Changes'
                    : 'Publish'}
              </button>

              {mode === 'edit' && saintId && status === 'published' ? (
                <button
                  type="button"
                  onClick={() => void handleUnpublish()}
                  disabled={busyAction !== null}
                  className="inline-flex min-h-[48px] items-center justify-center rounded-full border px-5 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-50"
                  style={{
                    background: 'var(--surface-2)',
                    borderColor: 'var(--line)',
                    color: 'var(--action-outline)',
                  }}
                >
                  {busyAction === 'unpublish' ? 'Unpublishing…' : 'Unpublish'}
                </button>
              ) : null}

              {mode === 'edit' && saintId && !confirmingDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  disabled={busyAction !== null}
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

            {mode === 'edit' && saintId && confirmingDelete ? (
              <div
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4"
                style={{
                  background: 'var(--gold-soft)',
                  borderColor: 'var(--gold-ui)',
                }}
              >
                <p className="text-sm font-medium" style={{ color: 'var(--ink)' }}>
                  Delete this saint, its prayers, and novena permanently?
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    disabled={busyAction !== null}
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
                    onClick={() => void handleConfirmDelete()}
                    disabled={busyAction !== null}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full px-5 text-sm font-semibold"
                    style={{
                      background: 'var(--action)',
                      color: 'var(--action-ink)',
                    }}
                  >
                    {busyAction === 'delete' ? 'Deleting…' : 'Confirm Delete'}
                  </button>
                </div>
              </div>
            ) : null}
          </section>
        </div>

        {/* Live 390px Mobile Preview Pane */}
        <div
          data-testid="saint-preview-pane"
          className={
            mobilePane === 'preview'
              ? 'block'
              : 'hidden min-[960px]:block min-[960px]:sticky min-[960px]:top-4'
          }
        >
          <MobileSaintPreview saint={deferredPreviewData} />
        </div>
      </div>
    </div>
  );
}
