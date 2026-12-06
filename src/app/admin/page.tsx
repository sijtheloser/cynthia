import { cookies } from 'next/headers';
import Link from 'next/link';
import { SaintPortrait } from '@/components/reader/SaintPortrait';
import { requireAdmin } from '@/lib/auth/guards';
import { loadAdminOverviewData } from '@/lib/saints/admin-queries';
import { formatFeastLabel, getSaintTeaser } from '@/lib/saints/format';
import { formatLocalHeaderDate } from '@/lib/saints/queries';
import { resolveLocalCalendarParts } from '@/lib/saints/rotation';

export const dynamic = 'force-dynamic';

function decodeTimezoneCookie(rawCookie: string | undefined): string | null {
  if (!rawCookie) return null;
  try {
    return decodeURIComponent(rawCookie);
  } catch {
    return rawCookie;
  }
}

function formatCategoryLabel(category: 'morning' | 'evening' | 'devotion' | 'common'): string {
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

export default async function AdminOverviewPage() {
  const { supabase } = await requireAdmin();

  const cookieStore = await cookies();
  const decodedTz = decodeTimezoneCookie(cookieStore.get('saintly_tz')?.value);
  const localNow = resolveLocalCalendarParts(decodedTz);
  const activeDate = {
    year: localNow.year,
    month: localNow.month,
    day: localNow.day,
  };

  const [overview, headerDate] = await Promise.all([
    loadAdminOverviewData(supabase, activeDate),
    Promise.resolve(formatLocalHeaderDate(activeDate)),
  ]);

  const { todaySaint, todayIsFeast } = overview;

  return (
    <main className="space-y-6 pb-8">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="eyebrow">
            {headerDate.weekday} · {headerDate.dateLabel}
          </p>
          <h1
            className="font-serif-display text-3xl font-medium leading-tight"
            style={{ color: 'var(--ink)' }}
          >
            Curator Overview
          </h1>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>
            Publish saints, portrait focal framing, daily prayers, and standalone novenas for your
            family library.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/admin/saints/new"
            className="inline-flex min-h-[48px] items-center justify-center rounded-full px-5 text-sm font-semibold transition active:scale-[0.98]"
            style={{
              background: 'var(--action)',
              color: 'var(--action-ink)',
            }}
          >
            + Add Saint
          </Link>
          <Link
            href="/admin/prayers/new"
            className="inline-flex min-h-[48px] items-center justify-center rounded-full border px-5 text-sm font-semibold transition active:scale-[0.98]"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--line)',
              color: 'var(--action-outline)',
            }}
          >
            + Add Daily Prayer
          </Link>
          <Link
            href="/admin/novenas/new"
            className="inline-flex min-h-[48px] items-center justify-center rounded-full border px-5 text-sm font-semibold transition active:scale-[0.98]"
            style={{
              background: 'var(--surface)',
              borderColor: 'var(--line)',
              color: 'var(--action-outline)',
            }}
          >
            + Add Novena
          </Link>
        </div>
      </section>

      <section
        aria-label="Catalog counts"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
      >
        <div className="card-surface p-4 space-y-1">
          <p className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
            Published Saints
          </p>
          <p className="font-serif-display text-3xl font-semibold" style={{ color: 'var(--ink)' }}>
            {overview.publishedSaintsCount}
          </p>
        </div>

        <div
          className="card-surface p-4 space-y-1"
          style={{
            background: overview.draftSaintsCount > 0 ? 'var(--gold-soft)' : 'var(--surface)',
          }}
        >
          <p className="text-xs font-semibold" style={{ color: 'var(--gold-ink)' }}>
            Draft Saints
          </p>
          <p className="font-serif-display text-3xl font-semibold" style={{ color: 'var(--ink)' }}>
            {overview.draftSaintsCount}
          </p>
        </div>

        <div className="card-surface p-4 space-y-1">
          <p className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
            Published Prayers
          </p>
          <p className="font-serif-display text-3xl font-semibold" style={{ color: 'var(--ink)' }}>
            {overview.publishedPrayersCount}
          </p>
        </div>

        <div
          className="card-surface p-4 space-y-1"
          style={{
            background: overview.draftPrayersCount > 0 ? 'var(--gold-soft)' : 'var(--surface)',
          }}
        >
          <p className="text-xs font-semibold" style={{ color: 'var(--gold-ink)' }}>
            Draft Prayers
          </p>
          <p className="font-serif-display text-3xl font-semibold" style={{ color: 'var(--ink)' }}>
            {overview.draftPrayersCount}
          </p>
        </div>

        <div className="card-surface p-4 space-y-1">
          <p className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
            Published Novenas
          </p>
          <p className="font-serif-display text-3xl font-semibold" style={{ color: 'var(--ink)' }}>
            {overview.publishedStandaloneNovenasCount}
          </p>
        </div>

        <div
          className="card-surface p-4 space-y-1"
          style={{
            background:
              overview.draftStandaloneNovenasCount > 0 ? 'var(--gold-soft)' : 'var(--surface)',
          }}
        >
          <p className="text-xs font-semibold" style={{ color: 'var(--gold-ink)' }}>
            Draft Novenas
          </p>
          <p className="font-serif-display text-3xl font-semibold" style={{ color: 'var(--ink)' }}>
            {overview.draftStandaloneNovenasCount}
          </p>
        </div>
      </section>

      <section aria-label="Today's scheduled Saint of the Day" className="card-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <p className="eyebrow">Today&apos;s Scheduled Saint of the Day</p>
            <p className="text-xs" style={{ color: 'var(--muted)' }}>
              {todaySaint
                ? todayIsFeast
                  ? 'Feast day observed today'
                  : 'Daily calendar rotation (no published feast today)'
                : 'No published saints scheduled yet'}
            </p>
          </div>
          {todaySaint ? (
            <span
              className="inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold"
              style={{
                background: todayIsFeast ? 'var(--gold-soft)' : 'var(--surface-2)',
                color: todayIsFeast ? 'var(--gold-ink)' : 'var(--ink-soft)',
              }}
            >
              {todayIsFeast ? 'Feast Day' : 'Rotation'}
            </span>
          ) : null}
        </div>

        {todaySaint ? (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <SaintPortrait
              name={todaySaint.name}
              portraitPath={todaySaint.portrait_path}
              portraitAlt={todaySaint.portrait_alt}
              portraitPosX={todaySaint.portrait_pos_x}
              portraitPosY={todaySaint.portrait_pos_y}
              tintPrimary={todaySaint.tint_primary}
              tintSecondary={todaySaint.tint_secondary}
              className="aspect-[4/5] w-full max-w-[160px] shrink-0 rounded-2xl"
              monogramClassName="text-5xl"
            />

            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-xs font-semibold" style={{ color: 'var(--gold-ink)' }}>
                {todaySaint.rank ? `${todaySaint.rank} · ` : ''}
                {formatFeastLabel(todaySaint.feast_month, todaySaint.feast_day)}
              </p>
              <h2
                className="font-serif-display text-2xl font-semibold leading-snug"
                style={{ color: 'var(--ink)' }}
              >
                {todaySaint.name}
              </h2>
              {todaySaint.subtitle ? (
                <p className="text-sm font-medium" style={{ color: 'var(--ink-soft)' }}>
                  {todaySaint.subtitle}
                </p>
              ) : null}
              <p className="text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
                {getSaintTeaser(todaySaint.teaser, todaySaint.background)}
              </p>

              <div className="flex flex-wrap gap-2 pt-1">
                <Link
                  href={`/admin/saints/${todaySaint.id}`}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full px-4 text-sm font-semibold transition active:scale-[0.98]"
                  style={{
                    background: 'var(--action)',
                    color: 'var(--action-ink)',
                  }}
                >
                  Edit Saint
                </Link>
                <Link
                  href={`/saints/${todaySaint.slug}`}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full border px-4 text-sm font-semibold transition active:scale-[0.98]"
                  style={{
                    background: 'var(--surface)',
                    borderColor: 'var(--line)',
                    color: 'var(--action-outline)',
                  }}
                >
                  Open in Reader
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <div
            className="rounded-2xl border p-5 text-center space-y-3"
            style={{ background: 'var(--surface-2)', borderColor: 'var(--line)' }}
          >
            <p className="text-sm" style={{ color: 'var(--ink-soft)' }}>
              Publish your first saint to display a daily featured saint on the home screen.
            </p>
            <Link
              href="/admin/saints/new"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full px-4 text-sm font-semibold"
              style={{ background: 'var(--action)', color: 'var(--action-ink)' }}
            >
              + Add Saint
            </Link>
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <section aria-label="Recent saints" className="card-surface p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
              Recent Saints
            </h2>
            <Link
              href="/admin/saints"
              className="inline-flex min-h-[44px] items-center px-2 text-sm font-semibold"
              style={{ color: 'var(--action-outline)' }}
            >
              View all
            </Link>
          </div>

          {overview.recentSaints.length > 0 ? (
            <ul className="space-y-2">
              {overview.recentSaints.map((saint) => {
                const isDraft = saint.status === 'draft';
                return (
                  <li key={saint.id}>
                    <Link
                      href={`/admin/saints/${saint.id}`}
                      className="flex min-h-[44px] items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 transition active:scale-[0.99]"
                      style={{
                        background: 'var(--surface)',
                        borderColor: 'var(--line)',
                      }}
                    >
                      <div className="min-w-0">
                        <p
                          className="font-serif-display truncate text-base font-medium"
                          style={{ color: 'var(--ink)' }}
                        >
                          {saint.name}
                        </p>
                        <p className="text-xs" style={{ color: 'var(--muted)' }}>
                          {formatFeastLabel(saint.feast_month, saint.feast_day)}
                        </p>
                      </div>
                      <span
                        className="shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold"
                        style={{
                          background: isDraft ? 'var(--gold-soft)' : 'var(--surface-2)',
                          color: isDraft ? 'var(--gold-ink)' : 'var(--ink)',
                        }}
                      >
                        {isDraft ? 'Draft' : 'Published'}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm" style={{ color: 'var(--muted)' }}>
              No saints in the catalog yet.
            </p>
          )}
        </section>

        <section aria-label="Recent daily prayers" className="card-surface p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
              Recent Daily Prayers
            </h2>
            <Link
              href="/admin/prayers"
              className="inline-flex min-h-[44px] items-center px-2 text-sm font-semibold"
              style={{ color: 'var(--action-outline)' }}
            >
              View all
            </Link>
          </div>

          {overview.recentPrayers.length > 0 ? (
            <ul className="space-y-2">
              {overview.recentPrayers.map((prayer) => {
                const isDraft = prayer.status === 'draft';
                return (
                  <li key={prayer.id}>
                    <Link
                      href={`/admin/prayers/${prayer.id}`}
                      className="flex min-h-[44px] items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 transition active:scale-[0.99]"
                      style={{
                        background: 'var(--surface)',
                        borderColor: 'var(--line)',
                      }}
                    >
                      <div className="min-w-0">
                        <p
                          className="font-serif-display truncate text-base font-medium"
                          style={{ color: 'var(--ink)' }}
                        >
                          {prayer.title}
                        </p>
                        <p className="text-xs" style={{ color: 'var(--muted)' }}>
                          {formatCategoryLabel(prayer.category)}
                        </p>
                      </div>
                      <span
                        className="shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold"
                        style={{
                          background: isDraft ? 'var(--gold-soft)' : 'var(--surface-2)',
                          color: isDraft ? 'var(--gold-ink)' : 'var(--ink)',
                        }}
                      >
                        {isDraft ? 'Draft' : 'Published'}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm" style={{ color: 'var(--muted)' }}>
              No daily prayers in the catalog yet.
            </p>
          )}
        </section>

        <section aria-label="Recent standalone novenas" className="card-surface p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif-display text-xl font-medium" style={{ color: 'var(--ink)' }}>
              Recent Novenas
            </h2>
            <Link
              href="/admin/novenas"
              className="inline-flex min-h-[44px] items-center px-2 text-sm font-semibold"
              style={{ color: 'var(--action-outline)' }}
            >
              View all
            </Link>
          </div>

          {overview.recentStandaloneNovenas.length > 0 ? (
            <ul className="space-y-2">
              {overview.recentStandaloneNovenas.map((novena) => {
                const isDraft = novena.status === 'draft';
                return (
                  <li key={novena.id}>
                    <Link
                      href={`/admin/novenas/${novena.id}`}
                      className="flex min-h-[44px] items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 transition active:scale-[0.99]"
                      style={{
                        background: 'var(--surface)',
                        borderColor: 'var(--line)',
                      }}
                    >
                      <div className="min-w-0">
                        <p
                          className="font-serif-display truncate text-base font-medium"
                          style={{ color: 'var(--ink)' }}
                        >
                          {novena.title}
                        </p>
                        <p className="truncate text-xs" style={{ color: 'var(--muted)' }}>
                          {novena.when_prayed?.trim() || novena.subtitle?.trim() || `/${novena.slug}`}
                        </p>
                      </div>
                      <span
                        className="shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold"
                        style={{
                          background: isDraft ? 'var(--gold-soft)' : 'var(--surface-2)',
                          color: isDraft ? 'var(--gold-ink)' : 'var(--ink)',
                        }}
                      >
                        {isDraft ? 'Draft' : 'Published'}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm" style={{ color: 'var(--muted)' }}>
              No standalone novenas in the catalog yet.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
