import withSerwistInit from '@serwist/next';
import type { NextConfig } from 'next';

function getSupabasePortraitPattern(): NonNullable<NextConfig['images']>['remotePatterns'] {
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!rawUrl) return [];

  try {
    const parsed = new URL(rawUrl);
    const protocol = parsed.protocol === 'http:' ? 'http' : 'https';
    return [
      {
        protocol,
        hostname: parsed.hostname,
        ...(parsed.port ? { port: parsed.port } : {}),
        pathname: '/storage/v1/object/public/saint-portraits/**',
      },
    ];
  } catch {
    return [];
  }
}

function getSupabaseOrigin(): string {
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!rawUrl) return '';
  try {
    return new URL(rawUrl).origin;
  } catch {
    return '';
  }
}

const supabaseOrigin = getSupabaseOrigin();
const connectSources = ["'self'", 'https://*.supabase.co', 'wss://*.supabase.co', 'https://challenges.cloudflare.com'];
const imageSources = ["'self'", 'data:', 'blob:', 'https://*.supabase.co'];

if (supabaseOrigin && !connectSources.includes(supabaseOrigin)) {
  connectSources.push(supabaseOrigin);
}
if (supabaseOrigin && !imageSources.includes(supabaseOrigin)) {
  imageSources.push(supabaseOrigin);
}

const cspDirectives = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline'",
  `img-src ${imageSources.join(' ')}`,
  "font-src 'self' data:",
  `connect-src ${connectSources.join(' ')}`,
  "worker-src 'self'",
  "manifest-src 'self'",
  "frame-src 'self' https://challenges.cloudflare.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const withSerwist = withSerwistInit({
  swSrc: 'src/app/sw.ts',
  swDest: 'public/sw.js',
  register: false,
  reloadOnOnline: false,
  disable: process.env.NODE_ENV !== 'production',
  additionalPrecacheEntries: [
    { url: '/offline', revision: 'saintly-offline-v1' },
    { url: '/icons/icon.svg', revision: 'saintly-icon-v1' },
    { url: '/icons/icon-192.png', revision: 'saintly-icon-v1' },
    { url: '/icons/icon-512.png', revision: 'saintly-icon-v1' },
    { url: '/icons/icon-maskable-512.png', revision: 'saintly-icon-v1' },
    { url: '/icons/apple-touch-icon.png', revision: 'saintly-icon-v1' },
  ],
});

const nextConfig: NextConfig = {
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  outputFileTracingIncludes: {
    '/api/og/saint/[slug]': ['./src/assets/fonts/**/*'],
  },
  experimental: {
    staleTimes: {
      dynamic: 30,
    },
    serverActions: {
      bodySizeLimit: '4mb',
    },
  },
  images: {
    remotePatterns: getSupabasePortraitPattern(),
  },
  async headers() {
    const isNonProdVercel =
      Boolean(process.env.VERCEL_ENV) && process.env.VERCEL_ENV !== 'production';

    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: cspDirectives },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          ...(isNonProdVercel ? [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] : []),
        ],
      },
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
        ],
      },
    ];
  },
};

export default withSerwist(nextConfig);
