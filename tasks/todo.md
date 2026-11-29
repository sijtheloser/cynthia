# SAINTLY v1 — Implementation Tasks

Follows [tasks/plan.md](./plan.md) and [docs/spec/saintly-v1.md](../docs/spec/saintly-v1.md).

---

## Milestone 1: Foundation, Design System & Database Contract

### Task 1: Archive Static Prototype & Initialize Next.js + TypeScript + Vitest Workspace
**Description:** Move the original static prototype files into `prototype/` preserving git history, and scaffold the root Next.js App Router, TypeScript, Tailwind CSS v4, ESLint, and Vitest configuration.
**Acceptance criteria:**
- [x] Static prototype files (`index.html`, `css/`, `js/`, `icons/`, `manifest.webmanifest`, `tools/`, `README.md`) reside cleanly inside `prototype/`.
- [x] `package.json`, `tsconfig.json`, `postcss.config.mjs`, `next.config.ts`, `eslint.config.mjs`, `vitest.config.ts`, `.env.example`, `.gitignore`, and root `README.md` are configured (`next.config.ts` locks `images.remotePatterns` and emits baseline security headers including CSP).
- [x] `npm install` completes cleanly and packages resolve (`next`, `react`, `zod`, `sharp`, `@supabase/ssr`, `@supabase/supabase-js`, `@fontsource/eb-garamond`, `vitest`, `playwright`, `supabase`).
**Verification:**
- [x] `npm run lint` and `npm run typecheck` pass
**Dependencies:** None
**Files likely touched:**
- `prototype/*`
- `package.json`
- `next.config.ts`
- `tsconfig.json`
- `vitest.config.ts`
**Estimated scope:** Medium (scaffold + config)

### Task 2: Marian Design System Tokens, Root Layout & Pure Domain Helpers
**Description:** Implement the WCAG AA-verified Marian Royal Blue & Heavenly Gold CSS design system (light and midnight-navy dark modes, `--reader-scale` applied to both prayers and saint prose), root Next.js layout with self-hosted `EB Garamond` and `saintly_tz` cookie sync, and pure unit-tested domain helpers (`rotation`, `format`, `safeNextPath`).
**Acceptance criteria:**
- [x] `src/app/globals.css` defines all Section 2 light/dark tokens including `--action`, `--action-ink`, `--action-outline`, `--gold-ink` (`#8a6314`), `--gold-ui` (`#9e7118`), `--muted` (`#4e637e`), and `--reader-scale` scaling for both `.prayer-text` and `.prose`.
- [x] `src/app/layout.tsx` bundles `EB Garamond`, sets dual light/dark `themeColor` metadata, and installs the `saintly_tz` timezone cookie sync script cleanly.
- [x] `src/lib/saints/rotation.ts`, `src/lib/saints/format.ts`, and `src/lib/auth/safe-next-path.ts` pass comprehensive Vitest tests covering `0` saints, `Feb 29` non-leap observation, invalid `?date=`, multi-feast tie-breaking, `/\evil.com` redirect blocking, honorific stripping, strict `(parenthetical)` rubric parsing, and `"March 19"` / `"19 March"` / `"Mar 19"` feast search matching.
**Verification:**
- [x] Tests pass: `npm test`
- [x] Build succeeds: `npm run build`
**Dependencies:** Task 1
**Files likely touched:**
- `src/app/globals.css`
- `src/app/layout.tsx`
- `src/app/page.tsx`
- `src/lib/saints/rotation.ts`
- `src/lib/saints/format.ts`
- `src/lib/auth/safe-next-path.ts`
- `tests/unit/domain-helpers.test.ts`
**Estimated scope:** Medium

### Task 3: Supabase Config, Complete v1 PostgreSQL Schema/RLS Migration & Database Types
**Description:** Author `supabase/config.toml` (Auth rate limits, Turnstile captcha config, custom OTP templates) and the complete v1 SQL migration (`profiles`, `saints`, `saint_prayers`, `saint_novenas`, `daily_prayers`, `user_favourites`, `user_novena_progress`, hardened `guard_profile_update()`, transactional `admin_save_saint` RPC, narrow `get_saint_og_preview` / `get_prayer_og_preview` RPCs, `InitPlan`-wrapped RLS policies, and `saint-portraits` bucket policies) plus TypeScript database types.
**Acceptance criteria:**
- [x] `supabase/migrations/20261125000001_saintly_v1_schema.sql` contains all constraints (valid calendar dates per month, draft-tolerant nulls + publish completeness check, 1D non-null arrays, 9-day novena JSONB validation, `user_novena_progress` FK to `saint_novenas`, immutable `<uuid>.jpg` portrait pattern, `https://` `source_url`), transactional `admin_save_saint` RPC, and hardened RLS/Storage policies with no `anon` `.list()` access.
- [x] `supabase/config.toml` configures local Mailpit, Auth rate limits, Turnstile test settings, and OTP templates (`{{ .Token }}`, `{{ .TokenHash }}`).
- [x] `src/lib/supabase/database.types.ts` cleanly types all tables and RPCs and compiles under `tsc --noEmit`.
**Verification:**
- [x] Typecheck and build pass: `npm run typecheck && npm run build`
**Dependencies:** Task 1
**Files likely touched:**
- `supabase/config.toml`
- `supabase/migrations/20261125000001_saintly_v1_schema.sql`
- `src/lib/supabase/database.types.ts`
**Estimated scope:** Medium

### Checkpoint 1: After Tasks 1–3
- [x] `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` all pass cleanly
- [x] Original prototype preserved untouched under `prototype/`
- [x] Review Milestone 1 foundation with user before Milestone 2

---

## Milestone 2: Auth, Sign-In Gate, Seed Pipeline & Account Safety

### Task 4: Supabase SSR/Browser/Admin Clients, Middleware & `getUser()` Auth Guards
**Description:** Implement Supabase browser, server-cookie, and `service_role` admin clients, Next.js session-refresh middleware (explicitly passing through shareable reader routes without `307` redirects so WhatsApp crawlers receive OG metadata), and server-side `getUser()`-based `requireUser` / `requireAdmin` guards plus idempotent `INITIAL_ADMIN_EMAILS` bootstrap helper.
**Acceptance criteria:**
- [x] Zero calls to `supabase.auth.getSession()` for auth decisions; all server guards verify via `supabase.auth.getUser()`.
- [x] Middleware refreshes sessions and redirects unauthenticated requests *only* on `/account` and `/admin/**` (never redirecting `/`, `/saints/**`, or `/prayers/**`).
- [x] `promoteVerifiedInitialAdmin(user)` safely promotes verified emails matching `process.env.INITIAL_ADMIN_EMAILS` using `service_role`.
**Verification:**
- [x] Unit tests for guards & bootstrap matching pass: `npm test`
- [x] `npm run lint && npm run typecheck`
**Dependencies:** Tasks 2, 3
**Files likely touched:**
- `src/lib/supabase/client.ts`
- `src/lib/supabase/server.ts`
- `src/lib/supabase/admin.ts`
- `src/middleware.ts`
- `src/lib/auth/guards.ts`
**Estimated scope:** Medium (5 files)

### Task 5: In-Screen 6-Digit Email OTP + Turnstile + Google Login, Sign-In Gate & Admin Bootstrap
**Description:** Build `/login`, `/auth/callback`, `/api/auth/bootstrap-admin`, and the reusable HTTP `200` `SignInGate` component supporting in-screen 6-digit Email OTP (primary) with Cloudflare Turnstile passed directly to Supabase `signInWithOtp`, Google OAuth with embedded WebView detection (`FBAN`/`FBAV`/`Instagram`/`Messenger`/`Line`), and PKCE/`token_hash` exchange.
**Acceptance criteria:**
- [x] Entering an email + passing Turnstile triggers `signInWithOtp`; entering the 6-digit code verifies inside the exact same window/PWA without opening Safari/Chrome, then runs `/api/auth/bootstrap-admin` and refreshes/redirects to `safeNextPath`.
- [x] Embedded WebView user agents show a calm warning on Google OAuth and spotlight the 6-digit email code flow.
- [x] Unauthenticated hits to shareable routes emit `Cache-Control: private, no-store` and `X-Saintly-Auth: gate`.
**Verification:**
- [x] Component/unit tests pass: `npm test`
- [x] `npm run build` succeeds
**Dependencies:** Task 4
**Files likely touched:**
- `src/app/(auth)/login/page.tsx`
- `src/app/auth/callback/route.ts`
- `src/app/api/auth/bootstrap-admin/route.ts`
- `src/components/reader/SignInGate.tsx`
- `src/components/auth/LoginForm.tsx`
**Estimated scope:** Medium (5 files)

### Task 6: Bundled Seed Portraits, Idempotent Seed Script & Local Supabase RLS Integration Tests
**Description:** Bundle local public-domain copies of the 5 prototype portraits under `scripts/seed-assets/`, write idempotent `scripts/seed.ts` (processing portraits with `sharp` into `<uuid>.jpg` and migrating all 5 saints, 4 common prayers, and 8 starter Morning/Evening/Devotion prayers), and write Vitest integration tests proving every PostgreSQL RLS & trigger invariant against local Supabase.
**Acceptance criteria:**
- [x] `npm run seed` succeeds offline from Wikimedia (`scripts/seed-assets/`), uploads normalized `.jpg` portraits, and populates saints + daily prayers idempotently.
- [x] Integration suite (`tests/integration/rls.test.ts`) proves: `anon` cannot read `saints`/`daily_prayers` or `.list()` `saint-portraits`; regular user cannot escalate `profiles.role` while `service_role` can; `user_favourites`/`user_novena_progress` reject draft UUIDs and isolate private intentions; `get_saint_og_preview` skips drafts; `admin_save_saint` rejects slug mutation after publish; and Mailpit 6-digit Email OTP delivers and verifies cleanly.
**Verification:**
- [x] `npx supabase start && npx supabase db push && npm run seed`
- [x] `npm test` (`tests/unit/seed-data.test.ts`) and `npm run test:rls` (`tests/integration/rls.test.ts`) pass 100% against local Supabase
**Dependencies:** Tasks 3, 4
**Files likely touched:**
- `scripts/seed-assets/*`
- `src/lib/saints/seed-data.ts`
- `scripts/seed.ts`
- `vitest.integration.config.ts`
- `tests/unit/seed-data.test.ts`
- `tests/integration/rls.test.ts`
**Estimated scope:** Medium

### Task 7: Account Preferences (`/account`), Sign-Out Cache/Storage Purge & Self-Service Account Deletion
**Description:** Build `/account` allowing signed-in relatives to view their email, switch Theme (`System | Light | Dark`), adjust default Reader Text Size (`reader_step`), jump to `/admin` if `role === 'admin'`, sign out (triggering `purgeClientSessionData()` across `CacheStorage`, `IndexedDB`, and user `localStorage`), or permanently delete their own account and private data.
**Acceptance criteria:**
- [x] `Sign Out` calls `supabase.auth.signOut()`, wipes dynamic service-worker caches, `IndexedDB`, and user-scoped `localStorage`, and navigates to `/login`.
- [x] `Delete My Account & Data` deletes the user via `service_role` server action (`auth.admin.deleteUser`), runs the same client purge, and signs out cleanly.
- [x] Theme & text size persist to `profiles` and update `<meta name="theme-color">` and `--reader-scale` immediately.
**Verification:**
- [x] Unit tests for `purgeClientSessionData()` and `AccountSettings` pass: `npm test`
- [x] `npm run lint && npm run typecheck`
**Dependencies:** Tasks 4, 5
**Files likely touched:**
- `src/app/(reader)/account/page.tsx`
- `src/app/(reader)/account/actions.ts`
- `src/components/reader/AccountSettings.tsx`
- `src/lib/offline/purge.ts`
- `tests/unit/purge-and-account.test.tsx`
**Estimated scope:** Medium (5 files)

### Checkpoint 2: After Tasks 4–7
- [x] Local Supabase starts cleanly; migrations and `npm run seed` complete with zero Wikimedia calls
- [x] Unit + RLS integration suites pass 100%
- [x] 6-digit Email OTP (via Mailpit) and `/account` preferences + Sign-Out purge verified
- [x] Review Milestone 2 with user before Milestone 3

---

## Milestone 3: Core Reader Offerings & WhatsApp Sharing

### Task 8: Cozy 480px Reader Shell, 4-Tab Bar (`#fav-badge`) & Local-Time Today Screen (`/`)
**Description:** Implement the `480px` pocket-book reader shell, responsive 4-tab bottom navigation (`Today | Saints | Prayers | Favourites` with `#fav-badge`, zero clipping at `320px`), and the `/` Today screen with `generateMetadata()`, Sign-In Gate when unauthenticated, time-aware Daily Prayer shortcut, Active Novenas strip, Saint of the Day hero + optional Co-feast banner, Quote card, conditional Quick Actions, and Upcoming Feasts (`daysUntilFeast >= 1`).
**Acceptance criteria:**
- [x] Unauthenticated `/` renders HTTP `200` Sign-In Gate with zero private or catalog story leakage; authenticated `/` renders with `X-Saintly-Auth: authenticated`.
- [x] Today uses `saintly_tz` cookie (or valid `?date=`) so Morning/Devotion/Evening shortcut, hero, co-feast banner, and upcoming feasts render cleanly without hydration mismatch or empty-catalog crash.
- [x] Bottom tab bar renders all 4 tabs and `#fav-badge` cleanly down to `320px` width.
**Verification:**
- [x] `npm run lint && npm run typecheck && npm run build` (plus `npm test`)
**Dependencies:** Tasks 5, 6
**Files likely touched:**
- `src/app/(reader)/layout.tsx`
- `src/components/reader/TabBar.tsx`
- `src/components/reader/SaintPortrait.tsx`
- `src/app/(reader)/page.tsx`
- `src/lib/saints/queries.ts`
**Estimated scope:** Medium (5 files)

### Task 9: Saints Library Search/Filter (`/saints`) & Saint Detail Views (`/saints/[slug]`, `/prayers`)
**Description:** Build the Saints Library (`/saints`) with instant search (name, subtitle, patronage, `"March 19"`/`"19 March"`/`"Mar 19"` feast labels), month filter, and patronage chips; plus `/saints/[slug]` and `/saints/[slug]/prayers` with public OG metadata (`get_saint_og_preview`), Sign-In Gate, optional `honours`/facts rendering, conditional tab hiding, and `--reader-scale` applied to saint biographies.
**Acceptance criteria:**
- [x] Searching `"lost"`, `"19 March"`, or `"Mar 19"` filters accurately; month and patronage chips combine cleanly.
- [x] Unauthenticated `/saints/[slug]` returns HTTP `200` with saint OG metadata and Sign-In Gate (zero `background`/`life`/`prayers` in RSC payload).
- [x] Saints with 0 prayers and no novena omit the `Prayers & Novenas` tab and `after-read` pray CTA; optional `honours`/`lived`/`patron_of` rows hide cleanly when empty.
**Verification:**
- [x] Component/unit filter tests pass: `npm test`
- [x] `npm run build` succeeds
**Dependencies:** Task 8
**Files likely touched:**
- `src/app/(reader)/saints/page.tsx`
- `src/components/reader/SaintsLibraryClient.tsx`
- `src/app/(reader)/saints/[slug]/page.tsx`
- `src/app/(reader)/saints/[slug]/prayers/page.tsx`
- `src/components/reader/SaintDetailView.tsx`
**Estimated scope:** Medium (5 files)

### Task 10: Distraction-Free Prayer Reader (`--reader-scale`, Rubrics) & Unified Prayers Tab
**Description:** Build the unified `/prayers` screen (`Daily | Novenas | Saint Prayers` segmented toggle) and focused tabbar-hidden prayer reader views (`/prayers/[slug]` and `/saints/[slug]/prayers/[prayerSlug]`) with `A / A` reader scale controls synced to `profiles.reader_step` and strict `(parenthetical)` rubric formatting.
**Acceptance criteria:**
- [x] `/prayers` switches smoothly between Daily (Morning, Evening, Catholic Devotions, Common), Novenas (Active first + catalog with `--gold-ui` progress bars), and searchable/grouped Saint Prayers.
- [x] Lines starting with `"Pray "` (e.g. *The Angelus*) render as normal prayer text, while `(parenthetical lines)` render as `.rubric`.
- [x] Both prayer reader routes enforce HTTP `200` Sign-In Gate + `get_prayer_og_preview` metadata when unauthenticated.
**Verification:**
- [x] `npm test && npm run lint && npm run typecheck`
**Dependencies:** Tasks 8, 9
**Files likely touched:**
- `src/app/(reader)/prayers/page.tsx`
- `src/app/(reader)/prayers/[slug]/page.tsx`
- `src/app/(reader)/saints/[slug]/prayers/[prayerSlug]/page.tsx`
- `src/components/reader/PrayerReader.tsx`
- `src/components/reader/PrayersHubClient.tsx`
**Estimated scope:** Medium (5 files)

### Task 11: 9-Day Novena Tracker (`5+4` `>= 44px` Buttons, Private Intention, Reset vs Remove) & Synced Favourites
**Description:** Build `/saints/[slug]/novena` with responsive `5 + 4` (`3×3` `< 360px`) `>= 44×44px` circular day buttons, private intention editor, distinct `Reset days` (keeps intention) vs `Remove novena` (deletes row) actions, and `/favourites` + reusable `FavouriteButton` action synced to `user_favourites` & `user_novena_progress`.
**Acceptance criteria:**
- [x] All 9 novena day buttons measure `>= 44×44px` across `320px–480px` viewports.
- [x] `Reset days` clears `completed_days` while preserving `intention`; `Remove novena` deletes the progress row.
- [x] Favourites toggle syncs immediately to Postgres, updates `#fav-badge`, and omits the `Pray` link on cards whose saint has neither prayers nor a novena.
**Verification:**
- [x] Unit/component tests + `npm run build`
**Dependencies:** Tasks 8, 9
**Files likely touched:**
- `src/app/(reader)/saints/[slug]/novena/page.tsx`
- `src/components/reader/NovenaTracker.tsx`
- `src/app/(reader)/favourites/page.tsx`
- `src/lib/saints/user-actions.ts`
- `src/components/reader/FavouriteButton.tsx`
**Estimated scope:** Medium (5 files)

### Task 12: Node + `sharp` `< 200 KB` JPEG WhatsApp OG Endpoint & Authenticated Quote Image Card Modal
**Description:** Implement `/api/og/saint/[slug]` on the Node.js runtime using bundled static `.ttf` `EB Garamond`, self-hosted `<uuid>.jpg` portraits, and `sharp` JPEG compression (`< 200 KB`) for WhatsApp previews, plus an auth-gated `?format=card` (`1080×1350`) Quote Card download and in-app share modal (hidden when `message_quote` is null).
**Acceptance criteria:**
- [x] `GET /api/og/saint/francis` returns `image/jpeg` (`1200×630`, `< 200 KB`), renders cleanly when `message_quote` is null (using `teaser`/`fallback_excerpt`), and returns `404` for drafts.
- [x] `GET /api/og/saint/francis?format=card` returns `401` unauthenticated and `1080×1350` PNG when authenticated with a quote.
- [x] Share button in `SaintDetailView` triggers native Web Share or opens the Quote Card download/copy modal.
**Verification:**
- [x] API/unit tests verify `< 200 KB` JPEG output and `401`/`404` status codes: `npm test`
**Dependencies:** Task 9
**Files likely touched:**
- `src/assets/fonts/*`
- `src/app/api/og/saint/[slug]/route.tsx`
- `src/components/reader/QuoteCardModal.tsx`
**Estimated scope:** Medium (3–4 files)

### Checkpoint 3: After Tasks 8–12
- [x] All 4 offerings (`Today`, `Saints`, `Prayers`, `Favourites`), Novena `5+4` tracker, and WhatsApp OG/Quote Card endpoints build and pass tests
- [x] Verified in browser at `320px`, `390px`, and desktop widths in both Light and Dark mode
- [x] Review Milestone 3 with user before Milestone 4

---

## Milestone 4: Curator `/admin` CMS Slices

### Task 13: Responsive Admin Shell, Overview Dashboard & `sharp` Portrait Upload Pipeline + FocalPointPicker
**Description:** Build the wide (`1120px`) `/admin` shell and overview dashboard (`/admin`), plus the admin-only portrait upload Server Action/API using `sharp` (`HEIC/JPEG/PNG/WebP` up to `15 MB` -> magic-byte verified, EXIF/GPS stripped, max `1600px`, baseline `.jpg`, immutable `<uuid>.jpg`, dark-clamped tint extraction `<= 0.18` luminance, orphan cleanup) and interactive `FocalPointPicker`.
**Acceptance criteria:**
- [x] Non-admins hitting `/admin/**` are redirected to `/`; admins see Published/Draft counts, Today's preview, and quick add buttons.
- [x] Uploading an image converts it server-side to `<uuid>.jpg` with zero EXIF metadata and luminance-clamped dark tints; tapping the image sets `portrait_pos_x` / `portrait_pos_y` visually without typing CSS coordinates.
**Verification:**
- [x] Unit tests for `sharp` tint clamping and upload validation pass: `npm test`
**Dependencies:** Tasks 4, 6
**Files likely touched:**
- `src/app/admin/layout.tsx`
- `src/app/admin/page.tsx`
- `src/app/admin/actions/upload-portrait.ts`
- `src/components/admin/FocalPointPicker.tsx`
- `src/lib/saints/tint.ts`
**Estimated scope:** Medium (5 files)

### Task 14: Responsive Saint Editor (`>= 960px` Split / `< 960px` Toggle), Atomic `admin_save_saint` Save & Live Mobile Preview
**Description:** Build `/admin/saints`, `/admin/saints/new`, and `/admin/saints/[id]` with split Form + `390px` Live Mobile Preview at `>= 960px` and sticky `Edit | Live Preview` toggle below `960px`, NFD auto-slugging locked after first publish, flexible Draft vs Publish validation, collapsible optional cards (Identity/Patronage/Honours, Quote, Prayers, 9-Day Novena, Credits/Source), and full route + OG cache revalidation.
**Acceptance criteria:**
- [x] Aunt can save an incomplete Draft (Name + Feast Day only), preview live on both desktop and phone widths, publish atomically via `admin_save_saint`, unpublish without losing `published_at`, and delete with orphan portrait cleanup.
- [x] Editing a published saint's name preserves its locked `slug`.
**Verification:**
- [x] Zod discriminated schema tests + `npm run build`
**Dependencies:** Task 13
**Files likely touched:**
- `src/app/admin/saints/page.tsx`
- `src/app/admin/saints/[id]/page.tsx`
- `src/app/admin/saints/actions.ts`
- `src/components/admin/SaintForm.tsx`
- `src/components/admin/MobileSaintPreview.tsx`
**Estimated scope:** Medium (5 files)

### Task 15: Daily Prayers & Devotions Admin Editor (`/admin/prayers/**`) with Live Preview
**Description:** Build `/admin/prayers`, `/admin/prayers/new`, and `/admin/prayers/[id]` enabling the curator to create, preview live on mobile, draft/publish, reorder, and delete Morning Prayers, Evening Prayers, Catholic Devotions, and Common Prayers (`daily_prayers`).
**Acceptance criteria:**
- [x] Curator can manage all 4 categories with live mobile `PrayerReader` preview showing `(parenthetical)` rubric styling.
- [x] Saving/publishing revalidates `/`, `/prayers`, and `/prayers/[slug]`, and locks published slugs.
**Verification:**
- [x] `npm test && npm run lint && npm run typecheck && npm run build`
**Dependencies:** Task 13
**Files likely touched:**
- `src/app/admin/prayers/page.tsx`
- `src/app/admin/prayers/[id]/page.tsx`
- `src/app/admin/prayers/actions.ts`
- `src/components/admin/PrayerForm.tsx`
- `src/lib/saints/prayer-schemas.ts`
**Estimated scope:** Medium (5 files)

### Checkpoint 4: After Tasks 13–15
- [x] Desktop and mobile `/admin` workflows verified end-to-end (upload portrait, focal tap, draft -> live preview -> publish saint, add daily prayer)
- [x] `npm run lint && npm run typecheck && npm test && npm run build` pass cleanly
- [x] Review Milestone 4 with user before Milestone 5

---

## Milestone 5: Offline PWA, End-to-End Verification & Launch Readiness

### Task 16: Serwist PWA Manifest, Auth-Guarded HTML/RSC Caches & Authenticated `IndexedDB` Offline Sync/Queue
**Description:** Wire `src/app/manifest.ts`, custom Royal Blue & Heavenly Gold PWA icons (`192`, `512`, `maskable`, Apple icon), `src/app/sw.ts` via Serwist (`NetworkOnly` on `/admin/**`, `/account`, `/login`, `/auth/**`; separate `saintly-pages-html` vs `saintly-pages-rsc` caches; `X-Saintly-Auth: authenticated` guard), `/api/offline-pack`, `IndexedDB` offline snapshot + toggle queue, and automatic `auth.onAuthStateChange` `SIGNED_OUT` / user-switch cache purge.
**Acceptance criteria:**
- [x] Signed-in reader can read cached saints, prayers, novenas, and portraits offline and toggle favourites/novena days (queued + synced on reconnect).
- [x] Unauthenticated Sign-In Gate responses (`X-Saintly-Auth: gate`) are never cached; signing out completely purges `saintly-pages-html`, `saintly-pages-rsc`, `IndexedDB`, and user-scoped `localStorage`.
**Verification:**
- [x] Production PWA build (`npm run build`) + offline unit/integration checks (`npm test`)
**Dependencies:** Tasks 7, 11
**Files likely touched:**
- `src/app/manifest.ts`
- `src/app/sw.ts`
- `src/app/api/offline-pack/route.ts`
- `src/lib/offline/idb.ts`
- `src/components/reader/OfflineSyncProvider.tsx`
**Estimated scope:** Medium (5 files)

### Task 17: Playwright End-to-End Suite
**Description:** Author `playwright.config.ts` and comprehensive `e2e/` test suites exercising unauthenticated OG + Sign-In Gate checks, 6-digit OTP login with Turnstile test key (reading Mailpit API), 4-tab navigation & search, `5+4` novena `>= 44px` buttons + `Reset days` intention preservation, offline reading + Sign-Out purge, and desktop + mobile `/admin` publishing flows.
**Acceptance criteria:**
- [x] `npm run test:e2e` executes cleanly against local Next.js + local Supabase + Mailpit.
- [x] Every critical security & UX invariant in Section 8 of `docs/spec/saintly-v1.md` is asserted without skipped or relaxed assertions.
**Verification:**
- [x] `npm run test:e2e` passes 100%
**Dependencies:** Tasks 12, 14, 15, 16
**Files likely touched:**
- `playwright.config.ts`
- `e2e/auth-and-og.spec.ts`
- `e2e/reader-and-novena.spec.ts`
- `e2e/offline-and-signout.spec.ts`
- `e2e/admin-cms.spec.ts`
**Estimated scope:** Medium (5 files)

### Task 18: WCAG AA Contrast & Ergonomics Audit, Production Build & Deployment/DNS Runbook
**Description:** Perform final automated & manual contrast/tap-target (`>= 44×44px`) verification across Light and Midnight Navy Dark modes (`--reader-scale` on both prayers and biographies), verify zero lint/typecheck/build issues, and write `docs/deployment-runbook.md` covering Stage 2 Cloudflare `.com`/`.app` domain setup, Resend `mail.<domain>` SPF/DKIM/DMARC, Supabase Pro + Turnstile + Google OAuth env vars, and aunt onboarding steps.
**Acceptance criteria:**
- [x] Contrast audit confirms `>= 4.5:1` text and `>= 3:1` UI graphics across light and dark modes; `9` novena buttons measure `>= 44×44px` at `320px` and `390px`.
- [x] `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`, and `npm run build` all pass cleanly after final edits.
- [x] `docs/deployment-runbook.md` documents exact Vercel, Supabase Pro, Cloudflare Turnstile/DNS, and Resend setup steps.
**Verification:**
- [x] `npm run lint && npm run typecheck && npm test && npm run test:e2e && npm run build`
**Dependencies:** Task 17
**Files likely touched:**
- `docs/deployment-runbook.md`
- `tests/unit/contrast.test.ts`
**Estimated scope:** Small

### Checkpoint 5: Complete
- [x] All 18 tasks and all 6 Success Criteria in `docs/spec/saintly-v1.md` verified and passing
- [x] Ready for user review and Stage 2 production launch
