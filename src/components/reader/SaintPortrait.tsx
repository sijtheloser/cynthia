'use client';

import { useState, type ReactNode } from 'react';
import { getSaintMonogram } from '@/lib/saints/format';

export interface SaintPortraitProps {
  name: string;
  portraitPath: string | null;
  portraitAlt?: string;
  portraitPosX?: number;
  portraitPosY?: number;
  tintPrimary?: string;
  tintSecondary?: string;
  priority?: boolean;
  className?: string;
  monogramClassName?: string;
  children?: ReactNode;
}

export function getSaintPortraitUrl(portraitPath: string | null): string | null {
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '');
  const cleanPath = portraitPath?.trim().replace(/^\/+/, '');
  if (!baseUrl || !cleanPath) return null;
  return `${baseUrl}/storage/v1/object/public/saint-portraits/${cleanPath}`;
}

export function SaintPortrait({
  name,
  portraitPath,
  portraitAlt = '',
  portraitPosX = 50,
  portraitPosY = 20,
  tintPrimary = '#0a2a59',
  tintSecondary = '#1c4478',
  priority = false,
  className = '',
  monogramClassName = 'text-5xl',
  children,
}: SaintPortraitProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const imageUrl = getSaintPortraitUrl(portraitPath);
  const showImage = Boolean(imageUrl && failedSrc !== imageUrl);
  const monogram = getSaintMonogram(name);

  return (
    <div
      className={`relative overflow-hidden select-none ${className}`}
      style={{
        background: `linear-gradient(160deg, ${tintPrimary}, ${tintSecondary})`,
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: 'radial-gradient(circle at 24% 18%, rgba(214, 166, 68, 0.24), transparent 58%)',
        }}
      />

      <span
        aria-hidden="true"
        className={`font-serif-display pointer-events-none absolute inset-0 flex items-center justify-center italic font-medium ${monogramClassName}`}
        style={{ color: 'rgba(244, 246, 250, 0.28)' }}
      >
        {monogram}
      </span>

      {showImage && imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageUrl}
          alt={portraitAlt}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          decoding="async"
          onError={() => setFailedSrc(imageUrl)}
          className="absolute inset-0 h-full w-full object-cover"
          style={{ objectPosition: `${portraitPosX}% ${portraitPosY}%` }}
        />
      ) : null}

      {children}
    </div>
  );
}
