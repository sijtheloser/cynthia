# Implementation Plan: SAINTLY v1

Source of truth:
- Confirmed intent: [docs/intent/saintly.md](../docs/intent/saintly.md)
- Technical specification: [docs/spec/saintly-v1.md](../docs/spec/saintly-v1.md)

## Overview

Build **SAINTLY**, a mobile-first Catholic devotional Progressive Web App (PWA) replacing the archived static prototype (`prototype/`) with a Next.js App Router + Supabase Pro + Vercel application. The app serves ~100–500 family members, relatives, friends, and community readers across four core offerings — **Saint of the Day**, **Daily Prayers**, **Saints Library**, and **Novenas & Devotions** — behind verified Email + Password accounts with a responsive overview Landing Page, while giving the curator a responsive `/admin` CMS to publish saints, daily prayers, and standalone 9-day novenas independently, plus a local liturgical-year saints importer (`mycatholic.life`).

## Architecture Decisions

- **Marian WCAG AA Design System:** Royal blue (`#0a2a59`), Heavenly gold (`#d6a644` decorative/dark CTA, `#8a6314` light-surface text, `#9e7118` light-surface UI graphics), White (`#ffffff`) cards on Soft-blue tint (`#f5f8fc`), plus Midnight Navy dark mode (`#081830` / `#0f2444`) and bundled self-hosted `EB Garamond` scaling across both prayer texts and saint biographies.
- **Timezone-Consistent SSR (`saintly_tz`):** Client-synced IANA timezone cookie allows Next.js SSR to render the reader's exact local Saint of the Day, local date, and Morning/Afternoon/Evening Daily Prayer shortcut on initial HTML render without hydration mismatch or LCP/CLS shifts.
- **Verified Email + Password Auth + Landing Page + Personalization (Milestone 6):** Signed-out `/` renders a responsive `960px` overview **Landing Page** with **Create Account** (`/register`) and **Sign In** (`/login`) CTAs, while shared deep links (`/saints/[slug]`, `/prayers/[slug]`) preserve `< 200 KB` WhatsApp OG previews and show a saint/prayer preview overview gate. Auth is strictly **Email + Password** (Google OAuth removed): `/register` runs a 3-step guided flow (First/Last Name & Email -> 6-digit email verification code -> live 4-rule Password checklist), `/login` verifies Cloudflare Turnstile server-side (`siteverify`) and checks `profiles` by `lower(email)` first (routing unregistered or unfinished accounts straight to `/register?email=...`), `/forgot-password` recovers via 6-digit code, and `profiles.first_name` / `last_name` personalize Today's greeting, the top-right Account initials badge, and `/account` (with editable Name and collapsible Change Password).
- **Universal HTTP 200 Sign-In Gate + `< 200 KB` JPEG OG Cards:** Middleware never 307-redirects shareable reader routes so WhatsApp/iMessage crawlers always receive rich OG metadata via narrow `SECURITY DEFINER` RPCs (`get_saint_og_preview`, `get_prayer_og_preview`) while unauthenticated browsers see a gated `no-store` Sign-In Gate with zero leaked content. Node.js `/api/og/saint/[slug]` uses static `.ttf` fonts + `sharp` JPEG compression under WhatsApp's size cap.
- **Atomic CMS & EXIF-Stripped Immutable Portraits:** Admin portrait uploads normalize `HEIC/JPEG/PNG/WebP` via `sharp` into EXIF-stripped `<uuid>.jpg` files with dark-clamped tint extraction and no `anon` bucket listing. Multi-table saint saves run atomically via `public.admin_save_saint` RPC with draft-tolerant validation and locked published slugs.
- **Auth-Guarded Offline PWA:** Serwist splits HTML vs `RSC: 1` caches, refuses to cache unauthenticated Sign-In Gates (`X-Saintly-Auth: authenticated` guard), keeps `/admin/**`, `/account`, `/login`, `/auth/**` strictly `NetworkOnly`, syncs an authenticated `IndexedDB` offline bundle/queue, and purges all user caches/storage cleanly on Sign Out.
- **Full Liturgical-Year Catalog, Expanded Prayers & Standalone Novenas (Milestone 7):** Additive migration (`20261206000001_standalone_novenas_and_optional_portraits.sql`) relaxes `saints_published_completeness` so saints without an uploaded portrait can publish cleanly using the Marian monogram hero (`portrait_path = null`), adds `public.standalone_novenas` + `public.user_standalone_novena_progress` + `get_standalone_novena_og_preview` with InitPlan RLS, unifies saint and standalone novenas across `/`, `/prayers`, `/prayers/novenas/[slug]`, and offline sync, adds `/admin/novenas` + 365-day Saints/Admin catalog pagination & filters, expands `SEED_DAILY_PRAYERS` to ~24 verified public-domain prayers + 5 core standalone novenas + ~15–20 curated saint novenas/traditional prayers, and provides a local zero-new-dependency `npm run import:saints` CLI (`mycatholic.life`) that keeps verbatim third-party biographies out of Git while storing `source_url` attribution.
- **System Design & Performance Optimization (Milestone 8 — Branch `perf/system-design`):** Isolates all performance work on `perf/system-design` (keeping `main` untouched until side-by-side local + Vercel Preview comparison passes user review). Introduces Vercel ↔ Supabase region alignment verification, per-request React `cache()` auth/profile deduplication, `prefetch={false}` on high-cardinality list links, query payload trimming, a two-tier read architecture (`unstable_cache` + `revalidateTag` split into lean < 2 MB catalog indexes and per-slug detail keys behind `getCurrentUser()`, plus dynamic RLS user state, additive indexes, `saints.portrait_has_thumb`, and `get_catalog_version()` RPC), `loading.tsx` skeletons + `staleTimes` + local Story/Prayers tab switch + optimistic mutations, `ETag`/cooldown offline sync (with prompt first-time readiness), and `latin`/`latin-ext` `.woff2` font subsetting + `sharp` `256px` thumbnails (zero-404 flag + orphan cleanup).
- **Public-Domain Saint Portrait Sourcing & Sync Pipeline (Milestone 9):** Adds a fail-closed Wikimedia Commons / Wikidata portrait sourcing and local attachment workflow (`npm run find:portraits` + `src/lib/saints/wikimedia-portraits.ts`) accepting strictly `Public Domain` / `CC0` > `CC BY` > `CC BY-SA` (rejecting `NonFree`, `Fair use`, `-NC`, `-ND`, and unverified licenses), selecting `1280px` raster `thumburl` renders for oversized masters, writing a gitignored `imports/portrait-candidates/` visual review contact sheet (`review.html`), and promoting visually verified candidates into `imports/portraits/` alongside a Zod-validated `credits.json` sidecar + `--no-calendar` / `--update-credits` flags in `scripts/upsert-saint.ts`. Leaves existing Marian monogram fallback UI untouched, uses zero AI-generated artwork, never hotlinks Wikimedia URLs in production, and keeps paused `tasks/saints-calendar.md` untouched.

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
        ▼ [Checkpoint 5: v1 Baseline Complete]
  Profiles Name/Password Migration + Auth Schemas + Turnstile Verify + Seed/RLS (19)
        ├── Responsive 960px Landing Page + Shared Preview Gate + SW NetworkOnly (20)
        └── 3-Step /register Flow + Live 4-Rule PasswordChecklist + Admin Bootstrap (21)
              │
              ▼
        Existence-Aware /login + 3-Step /forgot-password Recovery (22)
              │
              ▼
        First/Last Name Greeting, Initials Badge, /account Name & Change Password + E2E (23)
              │
              ▼ [Checkpoint 6: Complete]
  Standalone Novenas & Optional-Portrait Migration, Types & Schemas (24)
        │
        ├── Standalone Novenas Reader, Unified Active Novenas, Actions & Offline Sync (25)
        ├── /admin/novenas Curator CMS & 365-Day Catalog Ergonomics (26)
        └── Expanded Public-Domain Daily Prayers, Curated Novenas Seed & mycatholic.life Importer (27)
              │
              ▼
        Milestone 7 Unit, RLS Integration & Playwright E2E Verification (28)
              │
              ▼ [Checkpoint 7: Complete]
  Performance Baseline Measurement on perf/system-design (29)
        │
        ▼
  Request Deduplication & Query Payload Diet (30)
        │
        ▼
  Two-Tier Catalog Cache (unstable_cache + revalidateTag) & Additive DB Indexes (31)
        │
        ├── Instant Navigation, Optimistic Novena & Local Detail Tabs (32)
        ├── Throttled ETag Offline Sync & Scoped Idle Warming (33)
        └── Latin WOFF2 Font Subsets, Sharp 256px Thumbnails & Main-Thread Polish (34)
              │
              ▼ [Checkpoint 8: Side-by-Side Comparison & Merge Gate]
  Wikimedia License/Scoring Library & Credits Sidecar (35)
        │
        ▼
  find:portraits CLI & upsert-saint Credits/--no-calendar Upgrades (36)
        │
        ▼
  Local December Portrait Sync, Sourcing, Visual Review & Full Gate (37)
        │
        ▼ [Checkpoint 9: Public-Domain Portrait Pipeline Complete]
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
- [x] Task 18: WCAG AA Contrast & Ergonomics Audit, Production Build & Deployment/DNS Runbook

**Checkpoint 5 — v1 Baseline Complete:** Full unit, RLS integration, and Playwright E2E suites pass; contrast/ergonomics targets verified; deployment runbook ready.

### Milestone 6: Overview Landing Page, Verified Email + Password Auth & Name Personalization
- [x] Task 19: Profile Name/Password Schema Migration, Auth Validation/Turnstile Helpers, Seed & RLS Tests
- [x] Task 20: Responsive Overview Landing Page (`/`) & Refactored Shared-Link Preview Gate
- [x] Task 21: 3-Step Guided Registration (`/register`) with Email OTP Verification & Live `PasswordChecklist`
- [x] Task 22: Existence-Aware Email + Password Login (`/login`) & 6-Digit Forgot Password (`/forgot-password`)
- [x] Task 23: Personalized Greeting, Initials Avatar Badge, `/account` Name & Change Password Editing, and Full E2E Suite

**Checkpoint 6 — Complete:** Responsive `/` Landing Page, shared-link WhatsApp OG + preview gate, 3-step verified `/register`, existence-aware `/login` + `/forgot-password`, First/Last Name personalization + `/account` Change Password, and all unit, RLS, E2E, contrast, and production build checks pass 100%.

### Milestone 7: Full Liturgical-Year Saints Catalog, Expanded Prayers & Standalone Novenas
- [x] Task 24: Additive Migration (`standalone_novenas`, `user_standalone_novena_progress`, Optional-Portrait Publish), DB Types & Zod Schemas
- [x] Task 25: Standalone Novenas Reader (`/prayers/novenas/[slug]`), Unified Active Novenas, Server Actions & Offline Sync
- [x] Task 26: `/admin/novenas` Curator CMS & 365-Day Catalog Ergonomics (Saints Pagination/Chip Cap & Admin Filters)
- [x] Task 27: Expanded Public-Domain Daily Prayers (~24), Curated Novenas Seed & Local `mycatholic.life` Importer CLI
- [x] Task 28: Milestone 7 Unit, RLS Integration & Playwright E2E Verification

**Checkpoint 7 — Complete:** Additive migration applies cleanly; standalone novenas work across `/`, `/prayers`, `/prayers/novenas/[slug]`, `/admin/novenas`, and offline sync; portrait-less saints publish cleanly with Marian monogram fallbacks; ~24 daily prayers + 5 core standalone novenas + curated saint prayers/novenas seed idempotently; `npm run import:saints -- --dry-run --limit=5` (and `--from-file`) pass; and full lint, typecheck, unit, contrast, RLS, Playwright E2E, and production build checks are green.

### Milestone 8: System Design & Performance Optimization (`perf/system-design`)
- [x] Task 29: Production Baseline Measurement, Region Alignment Check & Side-by-Side Worktree Setup (Phase 0)
- [x] Task 30: Per-Request Auth/Profile `cache()` Deduplication, Middleware Narrowing, List `prefetch={false}` & Query Diet (Phase 1)
- [x] Task 31: Two-Tier Shared Catalog Cache (< 2 MB Lean Indexes + Per-Slug Keys via `unstable_cache`/`revalidateTag`) & Additive DB Migration (Phase 2)
- [x] Task 32: Instant Navigation (`loading.tsx`, `staleTimes`), Local Story/Prayers Tab Switch & Optimistic Novena/Favourite UX (Phase 3)
- [x] Task 33: `ETag` / Cooldown Offline Pack Sync, Prompt First-Time Readiness & Scoped Idle Warming (Phase 4)
- [x] Task 34: `latin`+`latin-ext` `.woff2` Font Subsetting, `sharp` `256px` Thumbnails (Zero-404 + Backfill/Cleanup) & Main-Thread Polish (Phase 5)

**Checkpoint 8 — Complete (Pushed to `origin/main` for Vercel Production Deployment):** `origin/perf/system-design` (`fd30e6a`) merged into `main`, `vercel.json` (`sin1`) active, additive Milestone 8 migration applied to live Supabase (`ap-southeast-1`), portrait thumbnails backfilled locally (`4 succeeded, 0 failed`), full verification green (`lint`, `typecheck`, `test` 29 files / 233 tests, `test:rls` 8/8, `test:e2e` 13/13, `build`), `perf/system-design` branch and temporary stash cleaned up, and `main` pushed to GitHub.

### Milestone 9: Public-Domain Saint Portrait Sourcing & Sync Pipeline
- [x] Task 35: Wikimedia Commons / Wikidata License-Safe Portrait Library & Credits Sidecar
- [x] Task 36: Portrait Finder CLI (`find:portraits`) & `upsert-saint.ts` Credits / `--no-calendar` Sync Upgrades
- [x] Task 37: Local December Portrait Sync, Public-Domain Sourcing, Visual Verification & Full Gate

**Checkpoint 9 — Public-Domain Portrait Pipeline Complete:** `wikimedia-portraits` and `local-portraits` unit tests pass, `find:portraits` and `sync:portraits -- --no-calendar` attach visually verified open-licensed portraits to local December saints (leaving saints without acceptable artwork on the Marian monogram fallback), `tasks/saints-calendar.md` remains untouched, zero third-party media enters Git, and `lint`, `typecheck`, `test`, and `build` pass cleanly.

## Parallelization Opportunities

- **Must be sequential:** Tasks 1 -> 2 -> 3 (foundation & schema), Tasks 4 -> 5 (auth clients before login/gate), Tasks 16 -> 17 -> 18 (offline SW before full E2E), Tasks 19 -> (20 ║ 21) -> 22 -> 23 (Milestone 6 schema & shared helpers before UI/actions; `PasswordChecklist` from Task 21 reused in Task 22 & Task 23), and Tasks 24 -> (25 ║ 26 ║ 27) -> 28 (Milestone 7 migration/types/schemas before downstream reader, admin, and seed/importer slices; full verification & E2E in Task 28 after Slices 7.2–7.4 land).
- **Safe to parallelize after Checkpoint 2:** Tasks 6 (Seed/RLS tests) and 7 (`/account`), plus Tasks 8, 9, 10, and 12 once Task 4/5 contracts are locked.
- **Safe to parallelize after Checkpoint 3:** Task 15 (Daily Prayers Admin) can proceed alongside Task 14 once Task 13 (Admin Shell) lands.
- **Safe to parallelize in Milestone 6:** **Task 20 (Landing Page & Preview Gate)** and **Task 21 (3-Step `/register` & `PasswordChecklist`)** touch strictly disjoint files once Task 19 lands, and can be executed concurrently via **`/swarm`** with 2 dedicated workers (`workspace: "share"`).
- **Safe to parallelize in Milestone 7:** Once Task 24 lands, **Task 25 (Standalone Novenas Reader, Actions & Offline Sync)**, **Task 26 (`/admin/novenas` CMS & 365-Day Catalog Ergonomics)**, and **Task 27 (Expanded Prayers, Curated Novenas Seed & Local Importer CLI)** touch disjoint file sets and can run concurrently via **`/swarm`** (`workspace: "share"`), with the coordinator keeping shared root files (`package.json`, `tasks/*`, `handoff.md`) centrally integrated.
- **Safe to parallelize in Milestone 8:** Once Tasks 29 -> 30 -> 31 establish the baseline, deduplication, and two-tier catalog cache, **Task 32 (Navigation & Optimistic UX)**, **Task 33 (Offline Sync & Warming)**, and **Task 34 (Fonts, `sharp` Thumbnails & Main-Thread Polish)** can run in parallel via `/swarm` (`workspace: "share"`) if file ownership of `next.config.ts`, `SaintPortrait.tsx`, and `OfflineSyncProvider.tsx` is kept disjoint.
- **Sequential in Milestone 9:** Tasks 35 -> 36 -> 37 run sequentially (`wikimedia-portraits.ts` and `credits.json` schemas in Task 35 are consumed directly by `find:portraits` and `upsert-saint.ts` in Task 36, which are then executed and visually verified on local December saints in Task 37).

## Risks and Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Windows Node v26 native binary issues (`sharp`, `playwright`, `supabase`) | High | Validate `npm install`, `sharp`, and `npm run build` early in Milestone 1/2 before building downstream pipelines. |
| Docker daemon/config permission errors blocking local Supabase | High | Notice `C:\Users\Kento\.docker\config.json: Access is denied` in initial env check; resolve/verify Docker & `npx supabase start` at Checkpoint 2 before relying on local RLS tests. |
| Offline SW serving gated content after Sign Out on shared family devices | High | Enforce `X-Saintly-Auth: authenticated` header check before caching + mandatory `CacheStorage`/`IndexedDB`/`localStorage` wipe on `SIGNED_OUT`, covered by E2E test in Task 17. |
| Email enumeration on existence-aware `/login` and `/register` Step 1 | High | Require server-side Cloudflare Turnstile (`siteverify` via `TURNSTILE_SECRET_KEY`) before querying `profiles` by `lower(email)` using indexed `service_role` lookup, plus Supabase Auth rate limits. |
| Unfinished registration accounts (verified email in Step 2, abandoned before Step 3 password) | Med | Track `password_configured boolean not null default false` protected by `guard_profile_update()` so `/login` routes unfinished accounts cleanly to `/register` Step 1/3 instead of failing silently. |
| WhatsApp rejecting oversized PNG OG previews or Satori crashing on WebP | Med | Normalize all portraits to `.jpg` at upload and compress `ImageResponse` via `sharp` to `< 200 KB` JPEG. |
| Next.js `RSC: 1` vs `text/html` cache key collisions offline | Med | Explicit cache-key differentiation in Serwist SW plus authenticated `/api/offline-pack` `IndexedDB` fallback. |
| PostgREST 1,000-row cap truncating `saint_prayers` in `/api/offline-pack` at 365+ saints | Med | Paginate `saint_prayers` fetches inside `/api/offline-pack` and default missing standalone-novena arrays in older IDB snapshots to `[]` for smooth upgrades. |
| `mycatholic.life` HTML layout variance, anti-bot throttling, or canonical slug drift | Med | Isolate parsing inside unit-tested `src/lib/saints/mycatholic-parser.ts`, enforce polite `--delay-ms=750` throttling without bypassing anti-bot/CAPTCHA gates, support `--from-file=<json>` fallback, and preserve canonical slugs (`joseph`, `anthony`, `padre-pio`, `therese`, `francis`). |
| Re-running `seed` or `import:saints` accidentally wiping user novena progress or favourites | High | Upsert `saints`, `saint_novenas`, and `standalone_novenas` in-place (never delete-and-reinsert parent rows that cascade to `user_favourites`, `user_novena_progress`, or `user_standalone_novena_progress`). |
| Next.js 2 MB Data Cache per-entry ceiling silently skipping oversized `unstable_cache` payloads | High | Split cached catalog into lean list indexes (metadata/excerpts only, < 250 KB) and per-slug detail entries, invoked strictly after `getCurrentUser()` with `service_role` + test fallback. |
| Viewport `<Link>` prefetch storms firing dozens of Auth/DB checks on 365-item lists | Med | Set `prefetch={false}` on high-cardinality list cards (`SaintsLibraryClient`, `PrayersHubClient`, `FavouriteSaintCard`, `AdminSaintsListClient`, Today's upcoming feasts) while keeping prefetch on `TabBar` and hero card. |
| Speculative `<uuid>-thumb.jpg` 404s or orphan thumbnails left in Supabase Storage | Med | Gate thumbnail URLs via additive `saints.portrait_has_thumb boolean not null default false` + `scripts/backfill-thumbnails.ts` backfill, and delete both `<uuid>.jpg` and `<uuid>-thumb.jpg` on replace/delete. |
| Wikimedia license misattribution, non-portrait clutter, or touching paused `tasks/saints-calendar.md` | Med | Enforce fail-closed license allowlist (`PD`/`CC0` > `CC BY` > `CC BY-SA`; reject `NonFree`/`Fair use`/`NC`/`ND`), non-portrait scoring penalties, mandatory visual check via gitignored `review.html` before `--promote`, and `--no-calendar` on `sync:portraits`. |
