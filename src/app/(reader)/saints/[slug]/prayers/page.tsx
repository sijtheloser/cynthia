import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { SaintDetailView } from '@/components/reader/SaintDetailView';
import { SignInGate } from '@/components/reader/SignInGate';
import { getCurrentUser } from '@/lib/auth/guards';
import { safeNextPath } from '@/lib/auth/safe-next-path';
import { formatFeastLabel } from '@/lib/saints/format';
import {
  buildSaintOgMetadata,
  loadPublicSaintOgPreview,
  loadSaintDetailData,
} from '@/lib/saints/queries';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

interface SaintPrayersPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: SaintPrayersPageProps): Promise<Metadata> {
  const { slug } = await params;
  const supabase = await createServerSupabaseClient();
  const preview = await loadPublicSaintOgPreview(supabase, slug);
  return buildSaintOgMetadata(preview, slug);
}

export default async function SaintPrayersPage({ params }: SaintPrayersPageProps) {
  const [{ slug }, { supabase, user }] = await Promise.all([params, getCurrentUser()]);

  if (!user) {
    const preview = await loadPublicSaintOgPreview(supabase, slug);
    const nextPath = safeNextPath(`/saints/${slug}/prayers`);
    return (
      <SignInGate
        nextPath={nextPath}
        eyebrow={preview ? formatFeastLabel(preview.feast_month, preview.feast_day) : 'Welcome to SAINTLY'}
        title={preview ? `Sign in to read about ${preview.name}` : 'Sign in to read & pray'}
        subtitle={preview?.subtitle ?? undefined}
      />
    );
  }

  const detail = await loadSaintDetailData(supabase, user.id, slug);
  if (!detail) {
    notFound();
  }

  if (detail.prayers.length === 0 && !detail.novena) {
    redirect(`/saints/${detail.saint.slug}`);
  }

  return <SaintDetailView detail={detail} activeTab="prayers" />;
}
