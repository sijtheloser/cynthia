'use client';

import { memo, useState, type CSSProperties } from 'react';
import { SaintPortrait } from '@/components/reader/SaintPortrait';
import { formatFeastLabel, isRubricLine } from '@/lib/saints/format';
import type { SaintNovenaInput, SaintPrayerInput } from '@/lib/saints/schemas';

const PREVIEW_SCALES = [0.9, 1, 1.15, 1.3] as const;

export type PreviewScreen = 'story' | 'prayers' | 'novena';

export interface MobileSaintPreviewData {
  slug: string;
  name: string;
  subtitle: string | null;
  feastMonth: number;
  feastDay: number;
  rank: string | null;
  lived: string | null;
  patronOf: string[];
  honours: string | null;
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
  status: 'draft' | 'published';
  prayers: SaintPrayerInput[];
  novena: SaintNovenaInput | null;
}

export interface MobileSaintPreviewProps {
  saint: MobileSaintPreviewData;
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

function splitStoryParagraphs(raw: string): string[] {
  return raw
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

export const MobileSaintPreview = memo(function MobileSaintPreview({
  saint,
}: MobileSaintPreviewProps) {
  const [activeScreen, setActiveScreen] = useState<PreviewScreen>('story');
  const [scaleStep, setScaleStep] = useState<number>(1);
  const [selectedDayIndex, setSelectedDayIndex] = useState<number>(0);

  const readerScale = PREVIEW_SCALES[scaleStep] ?? 1;
  const displayName = saint.name.trim() || 'Untitled Saint';
  const feastLabel = formatFeastLabel(saint.feastMonth, saint.feastDay);
  const rankText = saint.rank?.trim() || '';
  const rankFeastChip = rankText ? `${rankText} · ${feastLabel}` : feastLabel;
  const subtitleText = saint.subtitle?.trim() || null;
  const livedText = saint.lived?.trim() || null;
  const honoursText = saint.honours?.trim() || null;
  const patronageItems = saint.patronOf.map((item) => item.trim()).filter(Boolean);

  const backgroundParagraphs = splitStoryParagraphs(saint.background);
  const lifeParagraphs = saint.life.map((p) => p.trim()).filter(Boolean);
  const messageQuote = saint.messageQuote?.trim() || null;
  const messageSource = saint.messageSource?.trim() || null;
  const messageText = saint.messageText?.trim() || null;
  const portraitCredit = saint.portraitCredit?.trim() || null;
  const safeSourceUrl = isSafeHttpsUrl(saint.sourceUrl);

  const prayers = saint.prayers;
  const novena = saint.novena;
  const safeDayIndex = Math.max(0, Math.min(8, selectedDayIndex));
  const activeNovenaDay = novena?.days[safeDayIndex] ?? {
    theme: `Day ${safeDayIndex + 1}`,
    text: '',
  };

  const containerStyle = {
    '--reader-scale': String(readerScale),
    background: 'var(--bg)',
    borderColor: 'var(--line)',
  } as CSSProperties;

  return (
    <aside
      aria-label="Mobile reader live preview"
      data-testid="mobile-saint-preview"
      className="mx-auto w-full max-w-[390px] overflow-hidden rounded-[28px] border shadow-[var(--shadow)]"
      style={containerStyle}
    >
      {/* Preview Chrome Header */}
      <div
        className="border-b px-4 py-3 space-y-2.5"
        style={{
          background: 'var(--surface)',
          borderColor: 'var(--line)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="eyebrow">390px Preview</span>
            <span
              className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              style={{
                background: saint.status === 'draft' ? 'var(--gold-soft)' : 'var(--surface-2)',
                color: saint.status === 'draft' ? 'var(--gold-ink)' : 'var(--ink)',
              }}
            >
              {saint.status === 'draft' ? 'Draft' : 'Published'}
            </span>
          </div>

          <div className="flex items-center gap-1.5" role="group" aria-label="Preview text size">
            <button
              type="button"
              onClick={() => setScaleStep((prev) => Math.max(0, prev - 1))}
              disabled={scaleStep <= 0}
              aria-label="Decrease preview text size"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border px-2.5 text-xs font-semibold transition active:scale-[0.96] disabled:opacity-40"
              style={{
                background: 'var(--surface-2)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              A-
            </button>

            <button
              type="button"
              onClick={() => setScaleStep((prev) => Math.min(PREVIEW_SCALES.length - 1, prev + 1))}
              disabled={scaleStep >= PREVIEW_SCALES.length - 1}
              aria-label="Increase preview text size"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border px-2.5 text-sm font-semibold transition active:scale-[0.96] disabled:opacity-40"
              style={{
                background: 'var(--surface-2)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              A+
            </button>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Preview screen"
          className="grid grid-cols-3 gap-1 rounded-2xl p-1"
          style={{ background: 'var(--surface-2)' }}
        >
          {(
            [
              { key: 'story', label: 'Story' },
              { key: 'prayers', label: 'Prayers & Novenas' },
              { key: 'novena', label: 'Novena' },
            ] as const
          ).map((tab) => {
            const active = activeScreen === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveScreen(tab.key)}
                className="flex min-h-[44px] items-center justify-center rounded-xl px-2 text-center text-xs font-semibold leading-tight transition"
                style={
                  active
                    ? {
                        background: 'var(--action)',
                        color: 'var(--action-ink)',
                      }
                    : {
                        color: 'var(--muted)',
                      }
                }
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Preview Body */}
      <div className="max-h-[78dvh] overflow-y-auto" style={{ background: 'var(--bg)' }}>
        {activeScreen === 'story' ? (
          <div>
            <div className="relative">
              <SaintPortrait
                name={displayName}
                portraitPath={saint.portraitPath}
                portraitAlt={saint.portraitAlt}
                portraitPosX={saint.portraitPosX}
                portraitPosY={saint.portraitPosY}
                tintPrimary={saint.tintPrimary}
                tintSecondary={saint.tintSecondary}
                className="h-[300px] w-full"
                monogramClassName="text-7xl"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(8, 24, 48, 0.52) 0%, rgba(8, 24, 48, 0.08) 40%, rgba(8, 24, 48, 0.44) 100%)',
                  }}
                />
              </SaintPortrait>
            </div>

            <div
              className="relative z-10 -mt-5 rounded-t-[24px] px-4 pt-5 pb-6 space-y-5"
              style={{ background: 'var(--bg)' }}
            >
              <header className="space-y-2">
                {rankFeastChip ? (
                  <span
                    className="inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold tracking-wide"
                    style={{
                      background: 'var(--gold-soft)',
                      color: 'var(--gold-ink)',
                    }}
                  >
                    {rankFeastChip}
                  </span>
                ) : null}

                <h2
                  className="font-serif-display text-3xl font-semibold leading-tight"
                  style={{ color: 'var(--ink)' }}
                >
                  {displayName}
                </h2>

                {subtitleText ? (
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
                    {subtitleText}
                  </p>
                ) : null}
              </header>

              {/* Facts Card (hides null/empty optional fields) */}
              <dl
                className="card-surface divide-y px-4"
                style={{ borderColor: 'var(--line)' }}
              >
                <div
                  className="flex items-baseline justify-between gap-4 py-3"
                  style={{ borderColor: 'var(--line)' }}
                >
                  <dt
                    className="text-xs font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--muted)' }}
                  >
                    Feast day
                  </dt>
                  <dd className="text-right text-sm font-medium" style={{ color: 'var(--ink)' }}>
                    {feastLabel}
                  </dd>
                </div>

                {livedText ? (
                  <div
                    className="flex items-baseline justify-between gap-4 py-3"
                    style={{ borderColor: 'var(--line)' }}
                  >
                    <dt
                      className="text-xs font-semibold uppercase tracking-wider"
                      style={{ color: 'var(--muted)' }}
                    >
                      Lived
                    </dt>
                    <dd className="text-right text-sm font-medium" style={{ color: 'var(--ink)' }}>
                      {livedText}
                    </dd>
                  </div>
                ) : null}

                {honoursText ? (
                  <div
                    className="flex items-baseline justify-between gap-4 py-3"
                    style={{ borderColor: 'var(--line)' }}
                  >
                    <dt
                      className="text-xs font-semibold uppercase tracking-wider"
                      style={{ color: 'var(--muted)' }}
                    >
                      Honours
                    </dt>
                    <dd className="text-right text-sm font-medium" style={{ color: 'var(--ink)' }}>
                      {honoursText}
                    </dd>
                  </div>
                ) : null}

                {patronageItems.length > 0 ? (
                  <div
                    className="flex items-baseline justify-between gap-4 py-3"
                    style={{ borderColor: 'var(--line)' }}
                  >
                    <dt
                      className="shrink-0 text-xs font-semibold uppercase tracking-wider"
                      style={{ color: 'var(--muted)' }}
                    >
                      Patron of
                    </dt>
                    <dd className="text-right text-sm font-medium" style={{ color: 'var(--ink)' }}>
                      {patronageItems.join(', ')}
                    </dd>
                  </div>
                ) : null}
              </dl>

              {/* Biography Sections */}
              <article className="space-y-5">
                {backgroundParagraphs.length > 0 ? (
                  <section className="space-y-2.5">
                    <h3
                      className="font-serif-display text-2xl font-medium"
                      style={{ color: 'var(--ink)' }}
                    >
                      Who was {displayName}?
                    </h3>
                    <div className="prose space-y-3.5">
                      {backgroundParagraphs.map((paragraph, index) => (
                        <p key={index}>{paragraph}</p>
                      ))}
                    </div>
                  </section>
                ) : (
                  <p className="text-xs italic" style={{ color: 'var(--muted)' }}>
                    Background story will appear here once entered.
                  </p>
                )}

                {lifeParagraphs.length > 0 ? (
                  <section className="space-y-2.5">
                    <h3
                      className="font-serif-display text-2xl font-medium"
                      style={{ color: 'var(--ink)' }}
                    >
                      Their life
                    </h3>
                    <div className="prose space-y-3.5">
                      {lifeParagraphs.map((paragraph, index) => (
                        <p key={index}>{paragraph}</p>
                      ))}
                    </div>
                  </section>
                ) : null}
              </article>

              {/* Quote Card (omitted when quote is empty) */}
              {messageQuote ? (
                <figure
                  className="rounded-[var(--radius)] p-5 space-y-2.5 shadow-[var(--shadow-sm)]"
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
                    className="font-serif-display text-xl italic leading-snug"
                    style={{ color: '#ffffff' }}
                  >
                    &ldquo;{messageQuote}&rdquo;
                  </blockquote>
                  {messageSource ? (
                    <figcaption className="text-xs font-semibold" style={{ color: '#e5bc62' }}>
                      {messageSource}
                    </figcaption>
                  ) : null}
                  {messageText ? (
                    <p className="pt-1 text-sm leading-relaxed" style={{ color: '#e8eef7' }}>
                      {messageText}
                    </p>
                  ) : null}
                </figure>
              ) : null}

              {portraitCredit || safeSourceUrl ? (
                <footer
                  className="space-y-1 border-t pt-3.5 text-xs"
                  style={{ borderColor: 'var(--line)', color: 'var(--muted)' }}
                >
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
          </div>
        ) : activeScreen === 'prayers' ? (
          <div className="px-4 py-5 space-y-5">
            <header className="space-y-1">
              <p className="eyebrow">{displayName}</p>
              <h2
                className="font-serif-display text-2xl font-semibold"
                style={{ color: 'var(--ink)' }}
              >
                Prayers &amp; Novenas
              </h2>
            </header>

            {prayers.length > 0 ? (
              <div className="space-y-4">
                {prayers.map((prayer, idx) => (
                  <article key={`${prayer.slug}-${idx}`} className="card-surface p-4 space-y-3">
                    <div className="space-y-0.5">
                      <p className="eyebrow">{prayer.kind || 'Prayer'}</p>
                      <h3
                        className="font-serif-display text-xl font-semibold"
                        style={{ color: 'var(--ink)' }}
                      >
                        {prayer.title.trim() || `Prayer ${idx + 1}`}
                      </h3>
                      {prayer.note ? (
                        <p className="text-xs" style={{ color: 'var(--muted)' }}>
                          {prayer.note}
                        </p>
                      ) : null}
                    </div>

                    <div className="prayer-text space-y-3">
                      {prayer.text
                        .map((line) => line.trim())
                        .filter(Boolean)
                        .map((line, lineIdx) => (
                          <p
                            key={lineIdx}
                            className={isRubricLine(line) ? 'rubric' : undefined}
                          >
                            {line}
                          </p>
                        ))}
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="card-surface p-5 text-center space-y-1.5">
                <p className="font-serif-display text-lg font-medium" style={{ color: 'var(--ink)' }}>
                  No saint prayers added
                </p>
                <p className="text-xs" style={{ color: 'var(--muted)' }}>
                  Saint prayers are optional. Readers will still see Common prayers when published.
                </p>
              </div>
            )}

            {novena ? (
              <section className="card-surface p-4 space-y-2.5">
                <p className="eyebrow">9-Day Novena</p>
                <h3
                  className="font-serif-display text-lg font-semibold"
                  style={{ color: 'var(--ink)' }}
                >
                  {novena.title.trim() || `Novena to ${displayName}`}
                </h3>
                {novena.whenPrayed ? (
                  <p className="text-xs" style={{ color: 'var(--muted)' }}>
                    {novena.whenPrayed}
                  </p>
                ) : null}
                <button
                  type="button"
                  onClick={() => setActiveScreen('novena')}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full px-4 text-xs font-semibold transition active:scale-[0.98]"
                  style={{
                    background: 'var(--action)',
                    color: 'var(--action-ink)',
                  }}
                >
                  Preview 9-Day Novena
                </button>
              </section>
            ) : null}
          </div>
        ) : (
          <div className="px-4 py-5 space-y-5">
            {novena ? (
              <>
                <header className="space-y-1.5 text-center">
                  <p className="eyebrow">Nine days of prayer</p>
                  <h2
                    className="font-serif-display text-2xl font-semibold leading-tight"
                    style={{ color: 'var(--ink)' }}
                  >
                    {novena.title.trim() || `Novena to ${displayName}`}
                  </h2>
                  <p className="text-xs font-medium" style={{ color: 'var(--ink-soft)' }}>
                    {displayName}
                  </p>
                  {novena.whenPrayed ? (
                    <p className="text-xs" style={{ color: 'var(--muted)' }}>
                      {novena.whenPrayed}
                    </p>
                  ) : null}
                </header>

                <div
                  role="group"
                  aria-label="Preview novena days"
                  className="mx-auto flex max-w-[272px] flex-wrap justify-center gap-2"
                >
                  {Array.from({ length: 9 }, (_, index) => {
                    const active = index === safeDayIndex;
                    return (
                      <button
                        key={index}
                        type="button"
                        onClick={() => setSelectedDayIndex(index)}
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

                <section className="card-surface p-4 space-y-2.5">
                  <p className="eyebrow">Day {safeDayIndex + 1} of 9</p>
                  <h3
                    className="font-serif-display text-xl font-medium"
                    style={{ color: 'var(--ink)' }}
                  >
                    {activeNovenaDay.theme.trim() || `Day ${safeDayIndex + 1}`}
                  </h3>
                  <div className="prayer-text space-y-3">
                    {splitStoryParagraphs(activeNovenaDay.text).map((paragraph, index) => (
                      <p key={index}>{paragraph}</p>
                    ))}
                  </div>
                </section>

                <section className="prayer-text space-y-3">
                  {novena.opening.filter((line) => line.trim()).length > 0 ? (
                    <div className="space-y-2.5">
                      <h3
                        className="font-serif-display text-lg font-medium"
                        style={{ color: 'var(--ink)' }}
                      >
                        Novena prayer
                      </h3>
                      {novena.opening
                        .map((line) => line.trim())
                        .filter(Boolean)
                        .map((line, index) => (
                          <p
                            key={index}
                            className={isRubricLine(line) ? 'rubric' : undefined}
                          >
                            {line}
                          </p>
                        ))}
                    </div>
                  ) : null}

                  <div className="space-y-2.5 pt-2">
                    <h3
                      className="font-serif-display text-lg font-medium"
                      style={{ color: 'var(--ink)' }}
                    >
                      To finish
                    </h3>
                    {novena.closing
                      .map((line) => line.trim())
                      .filter(Boolean)
                      .map((line, index) => (
                        <p
                          key={index}
                          className={isRubricLine(line) ? 'rubric' : undefined}
                        >
                          {line}
                        </p>
                      ))}
                    {novena.invocation.trim() ? (
                      <p className="font-medium pt-1">{novena.invocation.trim()}</p>
                    ) : null}
                  </div>
                </section>
              </>
            ) : (
              <div className="card-surface p-6 text-center space-y-2">
                <p className="font-serif-display text-lg font-medium" style={{ color: 'var(--ink)' }}>
                  No 9-Day Novena configured
                </p>
                <p className="text-xs" style={{ color: 'var(--muted)' }}>
                  Enable the optional 9-Day Novena section in the editor to preview days and prayers here.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
});
