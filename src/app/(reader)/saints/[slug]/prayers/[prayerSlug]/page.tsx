import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PrayerReader } from '@/components/reader/PrayerReader';
import { SignInGate } from '@/components/reader/SignInGate';
import { getCurrentUser, getCurrentUserProfile } from '@/lib/auth/guards';
import { safeNextPath } from '@/lib/auth/safe-next-path';
import {
  buildPrayerOgMetadata,
  loadPublicPrayerOgPreview,
  loadSaintPrayerReaderData,
} from '@/lib/saints/prayer-queries';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

interface SaintPrayerDetailPageProps {
  params: Promise<{ slug: string; prayerSlug: string }>;
}

export async function generateMetadata({
  params,
}: SaintPrayerDetailPageProps): Promise<Metadata> {
  const { slug, prayerSlug } = await params;
  const supabase = await createServerSupabaseClient();
  const preview = await loadPublicPrayerOgPreview(supabase, prayerSlug, slug);
  return buildPrayerOgMetadata(preview, `/saints/${slug}/prayers/${prayerSlug}`);
}

export default async function SaintPrayerDetailPage({
  params,
}: SaintPrayerDetailPageProps) {
  const [{ slug, prayerSlug }, { supabase, user }] = await Promise.all([
    params,
    getCurrentUser(),
  ]);

  if (!user) {
    const preview = await loadPublicPrayerOgPreview(supabase, prayerSlug, slug);
    const nextPath = safeNextPath(`/saints/${slug}/prayers/${prayerSlug}`);
    return (
      <SignInGate
        nextPath={nextPath}
        eyebrow={preview?.subtitle ?? 'Saint Prayer'}
        title={preview ? `Sign in to pray ${preview.title}` : 'Sign in to read & pray'}
      />
    );
  }

  const profile = await getCurrentUserProfile();
  const data = await loadSaintPrayerReaderData(
    supabase,
    user.id,
    slug,
    prayerSlug,
    profile?.reader_step ?? null,
  );
  if (!data) {
    notFound();
  }

  return (
    <PrayerReader
      userId={user.id}
      initialReaderStep={data.readerStep}
      eyebrow={data.saint.name}
      title={data.prayer.title}
      kind={data.prayer.kind}
      lines={data.prayer.text}
      note={data.prayer.note}
      backHref={`/saints/${data.saint.slug}/prayers`}
      backLabel={`Back to ${data.saint.name} prayers`}
      novenaHref={data.hasNovena ? `/saints/${data.saint.slug}/novena` : null}
    />
  );
}
