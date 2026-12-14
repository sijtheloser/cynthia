import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PrayerReader } from '@/components/reader/PrayerReader';
import { SignInGate } from '@/components/reader/SignInGate';
import { getCurrentUser, getCurrentUserProfile } from '@/lib/auth/guards';
import { safeNextPath } from '@/lib/auth/safe-next-path';
import {
  buildPrayerOgMetadata,
  loadDailyPrayerReaderData,
  loadPublicPrayerOgPreview,
} from '@/lib/saints/prayer-queries';
import type { DailyPrayerCategory } from '@/lib/saints/queries';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

interface DailyPrayerPageProps {
  params: Promise<{ slug: string }>;
}

function getCategoryEyebrow(category: DailyPrayerCategory): string {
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

export async function generateMetadata({ params }: DailyPrayerPageProps): Promise<Metadata> {
  const { slug } = await params;
  const supabase = await createServerSupabaseClient();
  const preview = await loadPublicPrayerOgPreview(supabase, slug);
  return buildPrayerOgMetadata(preview, `/prayers/${slug}`);
}

export default async function DailyPrayerPage({ params }: DailyPrayerPageProps) {
  const [{ slug }, { supabase, user }] = await Promise.all([params, getCurrentUser()]);

  if (!user) {
    const preview = await loadPublicPrayerOgPreview(supabase, slug);
    const nextPath = safeNextPath(`/prayers/${slug}`);
    return (
      <SignInGate
        nextPath={nextPath}
        eyebrow={preview?.subtitle ?? 'Daily Prayer'}
        title={preview ? `Sign in to pray ${preview.title}` : 'Sign in to read & pray'}
      />
    );
  }

  const profile = await getCurrentUserProfile();
  const data = await loadDailyPrayerReaderData(
    supabase,
    user.id,
    slug,
    profile?.reader_step ?? null,
  );
  if (!data) {
    notFound();
  }

  return (
    <PrayerReader
      userId={user.id}
      initialReaderStep={data.readerStep}
      eyebrow={getCategoryEyebrow(data.prayer.category)}
      title={data.prayer.title}
      kind={data.prayer.kind}
      lines={data.prayer.text}
      note={data.prayer.note}
      backHref="/prayers"
      backLabel="Back to Prayers"
    />
  );
}
