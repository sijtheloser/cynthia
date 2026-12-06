import type { ReactNode } from 'react';
import { OfflineSyncProvider } from '@/components/reader/OfflineSyncProvider';
import { ReaderPrefsSync, type ThemePreference } from '@/components/reader/ReaderPrefsSync';
import { TabBar } from '@/components/reader/TabBar';
import { getCurrentUser } from '@/lib/auth/guards';
import {
  toggleFavouriteAction,
  toggleNovenaDayAction,
  toggleStandaloneNovenaDayAction,
} from '@/lib/saints/user-actions';

const READER_SCALES = [0.9, 1, 1.15, 1.3] as const;

export default async function ReaderLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  const { supabase, user } = await getCurrentUser();

  if (!user) {
    return <OfflineSyncProvider userId={null}>{children}</OfflineSyncProvider>;
  }

  const [profileResult, favouriteCountResult] = await Promise.all([
    supabase.from('profiles').select('reader_step, theme_pref').eq('id', user.id).maybeSingle(),
    supabase
      .from('user_favourites')
      .select('saint_id, saints!inner(id)', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('saints.status', 'published'),
  ]);

  const rawStep = profileResult.data?.reader_step ?? 1;
  const readerStep = Number.isInteger(rawStep) && rawStep >= 0 && rawStep <= 3 ? rawStep : 1;
  const rawTheme = profileResult.data?.theme_pref;
  const themePref: ThemePreference = rawTheme === 'light' || rawTheme === 'dark' ? rawTheme : 'system';
  const favouriteCount = favouriteCountResult.count ?? 0;
  const scale = READER_SCALES[readerStep] ?? 1;
  const prePaintScript = `(function(){try{var r=document.documentElement;r.style.setProperty('--reader-scale','${scale}');${
    themePref === 'system'
      ? "r.removeAttribute('data-theme');var d=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches;"
      : `r.setAttribute('data-theme','${themePref}');var d=${themePref === 'dark' ? 'true' : 'false'};`
  }var m=document.querySelector('meta[name="theme-color"]:not([media])');if(!m){m=document.createElement('meta');m.name='theme-color';document.head.appendChild(m);}m.content=d?'#081830':'#f5f8fc';}catch(e){}})();`;

  return (
    <OfflineSyncProvider
      userId={user.id}
      replayFavourite={toggleFavouriteAction}
      replayNovenaDay={toggleNovenaDayAction}
      replayStandaloneNovenaDay={toggleStandaloneNovenaDayAction}
    >
      <div className="app-shell">
        <script dangerouslySetInnerHTML={{ __html: prePaintScript }} />
        <ReaderPrefsSync userId={user.id} readerStep={readerStep} themePref={themePref} />
        {children}
        <TabBar favouriteCount={favouriteCount} />
      </div>
    </OfflineSyncProvider>
  );
}
