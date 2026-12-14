import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { NovenaTracker } from '@/components/reader/NovenaTracker';
import { SignInGate } from '@/components/reader/SignInGate';
import { getCurrentUser, getCurrentUserProfile } from '@/lib/auth/guards';
import { safeNextPath } from '@/lib/auth/safe-next-path';
import { formatFeastLabel } from '@/lib/saints/format';
import { loadSaintNovenaPageData } from '@/lib/saints/novena-queries';
import { buildSaintOgMetadata, loadPublicSaintOgPreview } from '@/lib/saints/queries';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

interface SaintNovenaPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: SaintNovenaPageProps): Promise<Metadata> {
  const { slug } = await params;
  const supabase = await createServerSupabaseClient();
  const preview = await loadPublicSaintOgPreview(supabase, slug);
  return buildSaintOgMetadata(preview, slug);
}

export default async function SaintNovenaPage({ params }: SaintNovenaPageProps) {
  const [{ slug }, { supabase, user }] = await Promise.all([params, getCurrentUser()]);

  if (!user) {
    const preview = await loadPublicSaintOgPreview(supabase, slug);
    const nextPath = safeNextPath(`/saints/${slug}/novena`);
    return (
      <SignInGate
        nextPath={nextPath}
        eyebrow={preview ? formatFeastLabel(preview.feast_month, preview.feast_day) : 'Nine Days of Prayer'}
        title={preview ? `Sign in to pray with ${preview.name}` : 'Sign in to pray the novena'}
        subtitle={preview?.subtitle ?? undefined}
      />
    );
  }

  const profile = await getCurrentUserProfile();
  const data = await loadSaintNovenaPageData(
    supabase,
    user.id,
    slug,
    profile?.reader_step ?? null,
  );
  if (!data) {
    notFound();
  }

  return (
    <NovenaTracker
      userId={user.id}
      saint={data.saint}
      novena={data.novena}
      initialCompletedDays={data.completedDays}
      initialIntention={data.intention}
      initialHasProgressRow={data.hasProgressRow}
      initialReaderStep={data.readerStep}
    />
  );
}
