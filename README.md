# SAINTLY

**SAINTLY** is a mobile-first Catholic devotional Progressive Web App (PWA) with a built-in `/admin` curator CMS for publishing saints, daily prayers, and nine-day novenas.

## Overview & Core Features

- **Saint of the Day (`/`):** Local-timezone feast rotation with co-feast banners, personalized greeting, active novena progress, daily quote, and upcoming feasts.
- **Saints Library (`/saints`):** Instant search by name, subtitle, patronage, or feast date (`"March 19"`, `"19 March"`, `"Mar 19"`), month filter, patronage chips, and pagination.
- **Daily Prayers & Novenas (`/prayers`):** Unified hub across **Daily** (Morning, Evening, Devotions, Common), **Novenas** (active, standalone general devotion novenas, and saint novenas with `5+4` day tracking and private intentions), and **Saint Prayers**.
- **Favourites (`/favourites`):** Synced saved saints with feast-day countdowns.
- **Curator CMS (`/admin`):** Manage saints (`/admin/saints`), daily prayers (`/admin/prayers`), and standalone novenas (`/admin/novenas`) with live desktop split / mobile toggle previews, optional portrait upload (`sharp` EXIF stripping, immutable `<uuid>.jpg` + `256px` thumbnails, focal-point framing), and Marian monogram fallback when no portrait is uploaded.
- **Authentication & Privacy:** Email + Password authentication behind Cloudflare Turnstile, 6-digit email verification during registration (`/register`), in-screen 6-digit password recovery (`/forgot-password`), and strict PostgreSQL Row-Level Security (RLS) isolating private novena intentions and favourites.
- **Offline PWA & Sharing:** Serwist service worker + `IndexedDB` offline reading and mutation queue with full cache/storage purge on Sign Out, plus `< 200 KB` JPEG WhatsApp Open Graph previews (`/api/og/saint/[slug]`) and `1080×1350` Quote Cards for signed-in readers.

## Tech Stack & Hosting

- **Framework:** Next.js 15 (App Router), React 19, TypeScript (`strict: true`), Tailwind CSS v4
- **Backend & Storage:** Supabase (PostgreSQL + RLS, Auth, Storage bucket `saint-portraits`, region `ap-southeast-2`)
- **Hosting:** Vercel (`vercel.json` pinned to `syd1` to co-locate with Supabase `ap-southeast-2`)
- **Email SMTP:** Brevo Custom SMTP (`smtp-relay.brevo.com`, port `587`)
- **Bot Protection:** Cloudflare Turnstile (client widget + server-side `siteverify` + Supabase Auth Captcha)
- **Offline & Media:** Serwist (`@serwist/next`), `sharp`, bundled `EB Garamond` subsets
- **Testing:** Vitest (unit, component, contrast, RLS integration), Playwright (E2E)

## Environment Variables

Copy `.env.example` to `.env.local` for local development, or configure these in Vercel **Project Settings -> Environment Variables**. Never commit `.env*` files, secret keys, or real email addresses.

| Variable | Exposure | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | Client & Server | Canonical base URL for metadata and Open Graph links (e.g. `http://localhost:3000` or production domain) |
| `NEXT_PUBLIC_SUPABASE_URL` | Client & Server | Supabase project URL (also configures `next.config.ts` image remote patterns and CSP) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client & Server | Supabase anonymous public key (protected by PostgreSQL RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only** | Used for auth email checks, registration finalization, admin promotion, account deletion, and catalog caching |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Client & Server | Cloudflare Turnstile site key (local test key in `.env.example`) |
| `TURNSTILE_SECRET_KEY` | **Server-only** | Cloudflare Turnstile secret key verified server-side and in Supabase Auth |
| `INITIAL_ADMIN_EMAILS` | **Server-only** | Comma-separated verified emails automatically promoted to `role = 'admin'` on registration completion and sign-in |

## Local Development Setup

### Prerequisites

- Node.js 20+
- Docker Desktop (for local Supabase Postgres, Auth, Storage, and Mailpit)

### Quick Start

```bash
cp .env.example .env.local
npm install
npx supabase start
npx supabase db push --local
npm run seed
npm run dev
```

- **App:** `http://localhost:3000`
- **Local Mailpit (6-digit OTP emails):** `http://localhost:54324`
- **Local Supabase Studio:** `http://localhost:54323`

Local demo accounts created by `npm run seed` strictly when pointed at `localhost` / `127.0.0.1` are skipped automatically on non-local Supabase URLs.

## Scripts & Verification

```bash
npm run dev                 # Start Next.js dev server (Turbopack)
npm run lint                # ESLint (Next.js core-web-vitals + TypeScript)
npm run typecheck           # TypeScript strict check (tsc --noEmit)
npm test                    # Vitest unit, component & contrast test suite
npm run test:rls            # PostgreSQL RLS & trigger integration tests (requires local Supabase)
npm run test:e2e            # Playwright end-to-end tests (requires local Supabase)
npm run build               # Production Next.js + Serwist PWA build
```

### Content & Media CLIs

```bash
npm run seed                                # Idempotently seed starter saints, daily prayers, and standalone novenas
npm run find:portraits -- --month=12        # Search license-safe Wikimedia Commons / Wikidata portrait candidates
npm run sync:portraits -- --no-calendar     # Normalize & upload date-keyed portraits from imports/portraits/
npm run backfill:thumbnails                 # Generate missing <= 256px portrait thumbnails in Storage
npm run import:saints -- --dry-run --limit=5 # Test liturgical-year saints importer
```

See [imports/portraits/README.md](imports/portraits/README.md) for local portrait naming conventions and sidecar metadata.

## Curator Admin Access

1. Add the curator's email address to the server-only `INITIAL_ADMIN_EMAILS` environment variable (comma-separated) and redeploy if hosted.
2. Have the curator register through `/register` (or sign in via `/login`). Once verified, `profiles.role` is automatically and idempotently promoted to `'admin'`.
3. Open `/account` -> **Open Curator Admin** to access `/admin`.
