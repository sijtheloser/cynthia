import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { NovenaTracker } from '@/components/reader/NovenaTracker';
import { SignInGate } from '@/components/reader/SignInGate';
import { getCurrentUser, getCurrentUserProfile } from '@/lib/auth/guards';
import { safeNextPath } from '@/lib/auth/safe-next-path';
import {
  buildStandaloneNovenaOgMetadata,
  loadPublicStandaloneNovenaOgPreview,
  loadStandaloneNovenaPageData,
} from '@/lib/saints/novena-queries';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

interface StandaloneNovenaPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: StandaloneNovenaPageProps): Promise<Metadata> {
  const { slug } = await params;
  const supabase = await createServerSupabaseClient();
  const preview = await loadPublicStandaloneNovenaOgPreview(supabase, slug);
  return buildStandaloneNovenaOgMetadata(preview, slug);
}

export default async function StandaloneNovenaPage({ params }: StandaloneNovenaPageProps) {
  const [{ slug }, { supabase, user }] = await Promise.all([params, getCurrentUser()]);

  if (!user) {
    const preview = await loadPublicStandaloneNovenaOgPreview(supabase, slug);
    const nextPath = safeNextPath(`/prayers/novenas/${slug}`);
    return (
      <SignInGate
        nextPath={nextPath}
        eyebrow={preview?.subtitle?.trim() || 'Nine Days of Prayer'}
        title={preview ? `Sign in to pray ${preview.title}` : 'Sign in to pray the novena'}
        subtitle={preview?.when_prayed ?? undefined}
      />
    );
  }

  const profile = await getCurrentUserProfile();
  const data = await loadStandaloneNovenaPageData(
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
      target={{
        kind: 'standalone',
        novenaId: data.novena.id,
        novenaSlug: data.novena.slug,
        subtitle: data.novena.subtitle,
      }}
      novena={data.novena}
      initialCompletedDays={data.completedDays}
      initialIntention={data.intention}
      initialHasProgressRow={data.hasProgressRow}
      initialReaderStep={data.readerStep}
    />
  );
}
