# Implementation Plan: SAINTLY v1

Source of truth:
- Confirmed intent: [docs/intent/saintly.md](../docs/intent/saintly.md)
- Technical specification: [docs/spec/saintly-v1.md](../docs/spec/saintly-v1.md)

## Overview

Build **SAINTLY**, a mobile-first Catholic devotional Progressive Web App (PWA) replacing the archived static prototype (`prototype/`) with a Next.js App Router + Supabase Pro + Vercel application. The app serves ~100–200 family members and friends across four core offerings — **Saint of the Day**, **Daily Prayers**, **Saints Library**, and **Novenas & Devotions** — behind mandatory passwordless accounts, while giving the curator a responsive `/admin` CMS to publish saints, prayers, and novenas independently.

## Architecture Decisions

- **Marian WCAG AA Design System:** Royal blue (`#0a2a59`), Heavenly gold (`#d6a644` decorative/dark CTA, `#8a6314` light-surface text, `#9e7118` light-surface UI graphics), White (`#ffffff`) cards on Soft-blue tint (`#f5f8fc`), plus Midnight Navy dark mode (`#081830` / `#0f2444`) and bundled self-hosted `EB Garamond` scaling across both prayer texts and saint biographies.
- **Timezone-Consistent SSR (`saintly_tz`):** Client-synced IANA timezone cookie allows Next.js SSR to render the reader's exact local Saint of the Day, local date, and Morning/Afternoon/Evening Daily Prayer shortcut on initial HTML render without hydration mismatch or LCP/CLS shifts.
- **Frictionless Passwordless Auth + Turnstile:** In-screen **6-digit Email OTP** as the primary email flow (preventing PKCE cookie splits in iOS standalone PWAs and WhatsApp/Messenger WebViews) + **Continue with Google** (with embedded WebView guidance), backed by Cloudflare Turnstile inside Supabase Auth (`auth.captcha`) and server-only `INITIAL_ADMIN_EMAILS` bootstrap on verified login.
- **Universal HTTP 200 Sign-In Gate + `< 200 KB` JPEG OG Cards:** Middleware never 307-redirects shareable reader routes so WhatsApp/iMessage crawlers always receive rich OG metadata via narrow `SECURITY DEFINER` RPCs (`get_saint_og_preview`, `get_prayer_og_preview`) while unauthenticated browsers see a gated `no-store` Sign-In Gate with zero leaked content. Node.js `/api/og/saint/[slug]` uses static `.ttf` fonts + `sharp` JPEG compression under WhatsApp's size cap.
- **Atomic CMS & EXIF-Stripped Immutable Portraits:** Admin portrait uploads normalize `HEIC/JPEG/PNG/WebP` via `sharp` into EXIF-stripped `<uuid>.jpg` files with dark-clamped tint extraction and no `anon` bucket listing. Multi-table saint saves run atomically via `public.admin_save_saint` RPC with draft-tolerant validation and locked published slugs.
- **Auth-Guarded Offline PWA:** Serwist splits HTML vs `RSC: 1` caches, refuses to cache unauthenticated Sign-In Gates (`X-Saintly-Auth: authenticated` guard), keeps `/admin/**`, `/account`, `/login`, `/auth/**` strictly `NetworkOnly`, syncs an authenticated `IndexedDB` offline bundle/queue, and purges all user caches/storage cleanly on Sign Out.

## Dependency Graph

```text
Archive Prototype + Workspace Config (Task 1)
  ├── Marian Tokens + Pure Domain Helpers (Task 2)
  └── Supabase Config + PostgreSQL Schema & RPCs (Task 3)
        │
        ▼ [Checkpoint 1: Foundation]
  Supabase SSR/Admin Clients + Auth Guards (Task 4)
        │
        ├── 6-Digit Email OTP + Google Login + Sign-In Gate (Task 5)
        ├── Bundled Seed Assets + Seed Script + RLS Tests (Task 6)
        └── Account Preferences + Sign-Out Purge + Self-Delete (Task 7)
              │
              ▼ [Checkpoint 2: Auth, Seed & Safety]
  ┌───────────────────────────┬───────────────────────────┐
  ▼                           ▼                           ▼
Reader Shell & Today (8)   Saints Library & Detail (9)   Prayers & Reader (10)
  │                           │                           │
  └───────────────┬───────────┴───────────────┬───────────┘
                  ▼                           ▼
      Novena 5+4 & Favourites (11)   WhatsApp OG & Quote Card (12)
                  │                           │
                  └─────────────┬─────────────┘
                                ▼ [Checkpoint 3: Reader & Sharing]
  Admin Shell + Portrait Sharp Upload + FocalPointPicker (13)
        ├── Responsive Saint Editor + Live Preview (14)
        └── Daily Prayers & Devotions Editor (15)
              │
              ▼ [Checkpoint 4: Curator CMS]
  Serwist PWA + Offline Pack + Sign-Out Wipe Verification (16)
        │
        ▼
  Playwright Full E2E Suite (17)
        │
        ▼
  Accessibility / Perf Polish + Production Build + Launch Runbook (18)
        │
        ▼ [Checkpoint 5: Complete]
```

## Task List

### Milestone 1: Foundation, Design System & Database Contract
- [x] Task 1: Archive Static Prototype & Initialize Next.js + TypeScript + Vitest Workspace
- [x] Task 2: Marian Design System Tokens, Root Layout & Pure Domain Helpers
- [x] Task 3: Supabase Config, Complete v1 PostgreSQL Schema/RLS Migration & Database Types

**Checkpoint 1 — Foundation:** `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` pass cleanly; `prototype/` preserves all original files untouched.

### Milestone 2: Auth, Sign-In Gate, Seed Pipeline & Account Safety
- [x] Task 4: Supabase SSR/Browser/Admin Clients, Middleware & `getUser()` Auth Guards
- [x] Task 5: In-Screen 6-Digit Email OTP + Turnstile + Google Login, Sign-In Gate & Admin Bootstrap
- [x] Task 6: Bundled Seed Portraits, Idempotent Seed Script & Local Supabase RLS Integration Tests
- [x] Task 7: Account Preferences (`/account`), Sign-Out Cache/Storage Purge & Self-Service Account Deletion

**Checkpoint 2 — Auth, Seed & Safety:** Local Supabase starts, migrations + seed succeed, RLS tests enforce zero unauthenticated/cross-user leaks, and 6-digit OTP + admin bootstrap work end-to-end.

### Milestone 3: Core Reader Offerings & WhatsApp Sharing
- [x] Task 8: Cozy 480px Reader Shell, 4-Tab Bar (`#fav-badge`) & Local-Time Today Screen (`/`)
- [x] Task 9: Saints Library Search/Filter (`/saints`) & Saint Detail Views (`/saints/[slug]`, `/prayers`)
- [x] Task 10: Distraction-Free Prayer Reader (`--reader-scale`, `(parenthetical)` rubrics) & Unified Prayers Tab
- [x] Task 11: 9-Day Novena Tracker (`5+4` `>= 44px` buttons, Private Intention, Reset vs Remove) & Synced Favourites
- [x] Task 12: Node + `sharp` `< 200 KB` JPEG WhatsApp OG Endpoint & Authenticated Quote Image Card Modal

**Checkpoint 3 — Reader & Sharing:** All 4 offerings work cleanly on desktop and 320px–390px mobile viewports; unauthenticated `/saints/francis` emits valid `< 200 KB` JPEG OG metadata + Sign-In Gate.

### Milestone 4: Curator `/admin` CMS Slices
- [x] Task 13: Responsive Admin Shell, Overview Dashboard & `sharp` Portrait Upload Pipeline + FocalPointPicker
- [x] Task 14: Responsive Saint Editor (`>= 960px` Split / `< 960px` Toggle), Atomic `admin_save_saint` Save & Live Mobile Preview
- [x] Task 15: Daily Prayers & Devotions Admin Editor (`/admin/prayers/**`) with Live Preview

**Checkpoint 4 — Curator CMS:** Admin can upload an iPhone portrait, set focal point, save an incomplete draft, preview live on desktop and mobile widths, publish atomically, and edit daily prayers.

### Milestone 5: Offline PWA, End-to-End Verification & Launch Readiness
- [x] Task 16: Serwist PWA Manifest, Auth-Guarded HTML/RSC Caches & Authenticated `IndexedDB` Offline Sync/Queue
- [x] Task 17: Playwright End-to-End Suite (Auth Gate + OG, 6-Digit OTP, Reader/Novena, Desktop+Mobile Admin, Sign-Out Purge)
- [ ] Task 18: WCAG AA Contrast & Ergonomics Audit, Production Build & Deployment/DNS Runbook

**Checkpoint 5 — Complete:** Full unit, RLS integration, and Playwright E2E suites pass; Lighthouse/contrast/LCP targets verified; deployment runbook ready for Stage 2 custom domain setup.

## Parallelization Opportunities

- **Must be sequential:** Tasks 1 -> 2 -> 3 (foundation & schema), Tasks 4 -> 5 (auth clients before login/gate), and Tasks 16 -> 17 -> 18 (offline SW before full E2E).
- **Safe to parallelize after Checkpoint 2:** Tasks 6 (Seed/RLS tests) and 7 (`/account`), plus Tasks 8, 9, 10, and 12 once Task 4/5 contracts are locked.
- **Safe to parallelize after Checkpoint 3:** Task 15 (Daily Prayers Admin) can proceed alongside Task 14 once Task 13 (Admin Shell) lands.

## Risks and Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Windows Node v26 native binary issues (`sharp`, `playwright`, `supabase`) | High | Validate `npm install`, `sharp`, and `npm run build` early in Milestone 1/2 before building downstream pipelines. |
| Docker daemon/config permission errors blocking local Supabase | High | Notice `C:\Users\Kento\.docker\config.json: Access is denied` in initial env check; resolve/verify Docker & `npx supabase start` at Checkpoint 2 before relying on local RLS tests. |
| Offline SW serving gated content after Sign Out on shared family devices | High | Enforce `X-Saintly-Auth: authenticated` header check before caching + mandatory `CacheStorage`/`IndexedDB`/`localStorage` wipe on `SIGNED_OUT`, covered by E2E test in Task 17. |
| WhatsApp rejecting oversized PNG OG previews or Satori crashing on WebP | Med | Normalize all portraits to `.jpg` at upload and compress `ImageResponse` via `sharp` to `< 200 KB` JPEG. |
| Next.js `RSC: 1` vs `text/html` cache key collisions offline | Med | Explicit cache-key differentiation in Serwist SW plus authenticated `/api/offline-pack` `IndexedDB` fallback. |
