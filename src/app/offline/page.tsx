import type { Metadata } from 'next';
import { OfflineFallbackClient } from '@/components/reader/OfflineFallbackClient';

export const metadata: Metadata = {
  title: 'Offline',
  robots: { index: false },
};

export default function OfflinePage() {
  return (
    <div className="app-shell">
      <OfflineFallbackClient />
    </div>
  );
}
