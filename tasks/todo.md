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

---

## Milestone 6: Overview Landing Page, Verified Email + Password Auth & Name Personalization

### Task 19: Profile Name/Password Schema Migration, Auth Validation/Turnstile Helpers, Seed & RLS Tests
**Description:** Author additive SQL migration `supabase/migrations/20261130000001_auth_names_and_password_state.sql` adding `first_name`, `last_name`, `password_configured`, and `profiles_email_lower_idx` to `public.profiles`, updating `handle_new_user()`/`handle_user_email_sync()`, and extending `guard_profile_update()` (`SECURITY INVOKER`) to protect `password_configured` alongside `role` and `email`. Update TypeScript DB types, add shared `src/lib/auth/password-schemas.ts` (4-rule password checklist helper, `First/Last Name` Zod schemas, `getUserInitials`, and server-side Cloudflare Turnstile `siteverify`), block `/register` & `/forgot-password` in `safeNextPath`, update local-only demo seeding in `scripts/seed.ts` (names + local dev password `SaintlyDemo123`), and expand `tests/integration/rls.test.ts` + unit tests.
**Acceptance criteria:**
- [x] `20261130000001_auth_names_and_password_state.sql` applies cleanly via `npx supabase db push`, adds `first_name`, `last_name`, `password_configured`, and `profiles_email_lower_idx`, and `guard_profile_update()` rejects client tampering with `password_configured` while permitting `first_name`/`last_name` updates.
- [x] `src/lib/auth/password-schemas.ts` validates the 4-rule password checklist (`8+ chars`, uppercase, lowercase, number, match), trims/validates `firstName`/`lastName` (`1..60`), derives 1–2 letter initials cleanly, and verifies Cloudflare Turnstile tokens server-side (supporting local test secret `1x0000000000000000000000000000000AA`).
- [x] `safeNextPath` blocks `/register` and `/forgot-password` redirect loops; `scripts/seed.ts` configures local demo accounts (`admin@saintly.app`, `reader@saintly.app`) with First/Last Name, `password_configured = true`, and local password strictly on localhost URLs.
**Verification:**
- [x] `npx supabase db push && npm run seed`
- [x] `npm test && npm run test:rls && npm run lint && npm run typecheck`
**Dependencies:** Task 18
**Files likely touched:**
- `supabase/migrations/20261130000001_auth_names_and_password_state.sql`
- `src/lib/supabase/database.types.ts`
- `src/lib/auth/password-schemas.ts`
- `src/lib/auth/safe-next-path.ts`
- `scripts/seed.ts`
- `tests/integration/rls.test.ts`
**Estimated scope:** Medium

### Task 20: Responsive Overview Landing Page (`/`) & Refactored Shared-Link Preview Gate
**Description:** Build the responsive (`max-width: 960px` desktop/tablet hero + 2×2 pillars grid, single-column mobile) `LandingPage` component rendered on unauthenticated `/` with **Create Account** (`/register`) and **Sign In** (`/login`) CTAs, refactor `SignInGate` for unauthenticated shared deep links (`/saints/**`, `/prayers/**`, `/favourites`) into a calm preview + brief overview card linking to `/login?next=...` and `/register?next=...` (preserving HTTP `200`, `Cache-Control: private, no-store`, `X-Saintly-Auth: gate`, and `< 200 KB` WhatsApp OG metadata with zero leaked story content), and add `/register` & `/forgot-password` to `NetworkOnly` routes in `src/app/sw.ts`.
**Acceptance criteria:**
- [x] Signed-out `/` renders the responsive `960px` Marian `LandingPage` highlighting all 4 pillars (*Saint of the Day, Daily Prayers, Saints Library, Nine-Day Novenas*) with `>= 44×44px` **Create Account** and **Sign In** CTAs and WCAG AA light/dark contrast.
- [x] Signed-out `/saints/francis` and `/prayers/the-angelus` continue returning HTTP `200`, `X-Saintly-Auth: gate`, valid OG metadata, zero biography/prayer payload, and links to `/login?next=...` & `/register?next=...`.
- [x] `src/app/sw.ts` treats `/register` and `/forgot-password` strictly as `NetworkOnly`.
**Verification:**
- [x] `npm test && npm run lint && npm run typecheck`
**Dependencies:** Task 19
**Files likely touched:**
- `src/components/reader/LandingPage.tsx`
- `src/components/reader/SignInGate.tsx`
- `src/app/(reader)/page.tsx`
- `src/app/sw.ts`
- `tests/unit/landing-and-gate.test.tsx`
**Estimated scope:** Medium (5 files)

### Task 21: 3-Step Guided Registration (`/register`) with Email OTP Verification & Live `PasswordChecklist`
**Description:** Build reusable `PasswordChecklist` (4 live green-check rules + Confirm Password match + Show/Hide eye toggle) and the `/register` 3-step registration flow: **(1)** First Name, Last Name & Email (+ Turnstile; server checks `profiles` by `lower(email)` and prompts `/login?email=...` if already completed, otherwise sends 6-digit verification code via `signInWithOtp`), **(2)** in-screen 6-digit OTP verification (`verifyOtp`), and **(3)** Password + Confirm Password setup calling `completeRegistrationAction` (sets password via `service_role`, persists `first_name`, `last_name`, `display_name`, `password_configured = true`, runs `promoteVerifiedInitialAdmin`, and redirects to `safeNextPath`).
**Acceptance criteria:**
- [x] Step 1 checks email existence behind server Turnstile `siteverify`: already-registered emails receive a friendly hint + 1-tap link to `/login?email=...`; new/unfinished emails receive a 6-digit verification code.
- [x] Step 2 verifies the 6-digit code in-screen without leaving the PWA/WebView before unlocking Step 3.
- [x] Step 3 enforces all 4 live password rules + match, sets the password and `first_name`/`last_name`/`password_configured = true`, auto-promotes `INITIAL_ADMIN_EMAILS`, and redirects cleanly to `safeNextPath`.
**Verification:**
- [x] `npm test && npm run lint && npm run typecheck`
**Dependencies:** Task 19 *(disjoint from Task 20 — safe to run in parallel with Task 20)*
**Files likely touched:**
- `src/components/auth/PasswordChecklist.tsx`
- `src/app/(auth)/register/actions.ts`
- `src/components/auth/RegisterForm.tsx`
- `src/app/(auth)/register/page.tsx`
- `tests/unit/register-flow.test.tsx`
**Estimated scope:** Medium (5 files)

### Task 22: Existence-Aware Email + Password Login (`/login`) & 6-Digit Forgot Password (`/forgot-password`)
**Description:** Rework `/login` to strictly **Email + Password** (removing Google OAuth and passwordless login) backed by `loginWithPasswordAction` (server-side Turnstile `siteverify` -> checks `profiles` by `lower(email)` first: returns `ACCOUNT_NOT_FOUND` or `REGISTRATION_INCOMPLETE` with a friendly callout routing to `/register?email=...&next=...`, else verifies password via `signInWithPassword` and runs `promoteVerifiedInitialAdmin`). Build `/forgot-password` with a 3-step in-screen 6-digit email code reset flow reusing `PasswordChecklist`, and ensure `/auth/callback` routes `!password_configured` users to `/register`.
**Acceptance criteria:**
- [x] Entering an unregistered email on `/login` returns a warm `"Create an account first"` prompt with a 1-tap link to `/register?email=<email>&next=<safeNext>`; unfinished accounts route cleanly to finish setup on `/register`.
- [x] Confirmed accounts validate password via `signInWithPassword`, showing `"Incorrect password. Please try again or reset your password."` on mismatch or signing straight in on match; zero Google OAuth buttons remain.
- [x] `/forgot-password` completes 3-step recovery (Email -> 6-digit code -> New 4-rule Password) in-screen and signs the user in cleanly.
**Verification:**
- [x] `npm test && npm run lint && npm run typecheck`
**Dependencies:** Tasks 19, 21
**Files likely touched:**
- `src/app/(auth)/login/actions.ts`
- `src/components/auth/LoginForm.tsx`
- `src/app/(auth)/login/page.tsx`
- `src/app/(auth)/forgot-password/page.tsx`
- `src/components/auth/ForgotPasswordForm.tsx`
- `tests/unit/auth-and-login.test.tsx`
**Estimated scope:** Medium

### Task 23: Personalized Greeting, Initials Avatar Badge, `/account` Name & Change Password Editing, and Full E2E Suite
**Description:** Personalize signed-in Today with `"Good morning, [FirstName]"` (time-of-day aware), introduce a reusable `>= 44×44px` `AccountAvatarLink` displaying user initials (`"MS"`, falling back to profile icon) across `/`, `/saints`, `/prayers`, and `/favourites`, add editable **First Name & Last Name** plus collapsible **Change Password** (verifying current password before updating) on `/account`, and update unit + Playwright E2E suites (`e2e/auth-and-og.spec.ts`, `e2e/helpers/e2e-fixtures.ts`) to exercise Landing Page -> 3-step `/register` -> personalized greeting -> Sign Out -> existence-aware `/login` -> `/forgot-password` -> `/account` updates.
**Acceptance criteria:**
- [x] Authenticated `/` greets `"Good morning, [FirstName]"` (or afternoon/evening) and all 4 primary tab headers display the user's initials badge (`>= 44×44px`) linking to `/account`.
- [x] `/account` displays full name + email, allows saving updated First & Last Name (immediately refreshing greetings/initials), and allows changing password after confirming the current password using `PasswordChecklist`.
- [x] Full verification gate passes 100%: `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:rls`, `npm run test:e2e`, and production `npm run build` (including `tests/unit/contrast.test.ts` across new components).
**Verification:**
- [x] `npm run lint && npm run typecheck && npm test && npm run test:rls && npm run test:e2e && npm run build`
**Dependencies:** Tasks 20, 21, 22
**Files likely touched:**
- `src/components/reader/AccountAvatarLink.tsx`
- `src/app/(reader)/layout.tsx`
- `src/app/(reader)/page.tsx`
- `src/app/(reader)/account/actions.ts`
- `src/components/reader/AccountSettings.tsx`
- `e2e/auth-and-og.spec.ts`
**Estimated scope:** Medium

### Checkpoint 6: Complete
- [x] All 23 tasks (Milestones 1–6) and all updated Success Criteria in `docs/spec/saintly-v1.md` verified and passing
- [x] Full unit, contrast, RLS integration, Playwright E2E, and production build green
- [x] Ready for final user review and Stage 2 launch

---

## Milestone 7: Full Liturgical-Year Saints Catalog, Expanded Prayers & Standalone Novenas

### Task 24: Additive Migration (`standalone_novenas`, `user_standalone_novena_progress`, Optional-Portrait Publish), DB Types & Zod Schemas
**Description:** Author additive SQL migration `supabase/migrations/20261206000001_standalone_novenas_and_optional_portraits.sql` relaxing `saints_published_completeness` to allow `portrait_path is null` (while keeping the immutable `<uuid>.jpg` regex when provided), creating `public.standalone_novenas` and `public.user_standalone_novena_progress` with `is_valid_novena_days(days)` and `set_updated_at` triggers, adding InitPlan RLS policies (published-or-admin reads, admin-only writes on `standalone_novenas`, per-user published-only writes on `user_standalone_novena_progress`), and creating narrow `SECURITY DEFINER` RPC `public.get_standalone_novena_og_preview(p_slug text)` granted to `anon, authenticated`. Update `src/lib/supabase/database.types.ts`, update `SaintPublishBaseSchema.portraitPath` in `src/lib/saints/schemas.ts` to use `DraftPortraitPathSchema`, and create `src/lib/saints/standalone-novena-schemas.ts`.
**Acceptance criteria:**
- [x] `20261206000001_standalone_novenas_and_optional_portraits.sql` applies cleanly via `npx supabase db push --local` with zero breaking changes to `saint_novenas`, `user_novena_progress`, or `admin_save_saint`.
- [x] `saints` accepts `status = 'published'` when `portrait_path is null` (falling back to the Marian monogram hero) while still rejecting invalid non-UUID portrait paths.
- [x] `src/lib/supabase/database.types.ts`, `src/lib/saints/schemas.ts`, and `src/lib/saints/standalone-novena-schemas.ts` compile cleanly under `strict: true` with zero `any`.
**Verification:**
- [x] `npx supabase db push --local`
- [x] `npm run lint && npm run typecheck && npm test`
**Dependencies:** Task 23
**Files likely touched:**
- `supabase/migrations/20261206000001_standalone_novenas_and_optional_portraits.sql`
- `src/lib/supabase/database.types.ts`
- `src/lib/saints/schemas.ts`
- `src/lib/saints/standalone-novena-schemas.ts`
**Estimated scope:** Medium (4 files)

### Task 25: Standalone Novenas Reader (`/prayers/novenas/[slug]`), Unified Active Novenas, Server Actions & Offline Sync
**Description:** Extend reader queries (`src/lib/saints/queries.ts`, `src/lib/saints/prayer-queries.ts`, `src/lib/saints/novena-queries.ts`) with a unified `ActiveNovenaItem` union (`kind: 'saint' | 'standalone'`), `loadStandaloneNovenaPageData`, and `loadPublicStandaloneNovenaOgPreview`. Add validated Server Actions (`toggleStandaloneNovenaDayAction`, `saveStandaloneNovenaIntentionAction`, `resetStandaloneNovenaDaysAction`, `removeStandaloneNovenaAction`) in `src/lib/saints/user-actions.ts`. Generalize `NovenaTracker` for saint and standalone targets, create `src/app/(reader)/prayers/novenas/[slug]/page.tsx` (HTTP `200` OG metadata + `SignInGate` unauthenticated, distraction-free `5+4` tracker authenticated), surface unified Active Novenas + **General Devotion Novenas** on `/` and `/prayers`, and extend `/api/offline-pack`, `src/lib/offline/idb.ts`, `OfflineSyncProvider.tsx`, and `src/app/(reader)/layout.tsx` with `standaloneNovenas`, `standaloneNovenaProgress`, `'standalone_novena_day'` queued mutations, backward-compatible defaults, and paginated `saint_prayers` fetching.
**Acceptance criteria:**
- [x] Unauthenticated `/prayers/novenas/[slug]` emits HTTP `200`, `Cache-Control: private, no-store`, `X-Saintly-Auth: gate`, public OG metadata from `get_standalone_novena_og_preview`, and zero novena prayer/reflection body in the RSC payload.
- [x] Authenticated readers can toggle any of the 9 `>= 44×44px` day buttons, save a private intention, `Reset days` (keeping intention), and `Remove novena` on `/prayers/novenas/[slug]`; progress appears in unified Active Novenas on `/` and `/prayers`.
- [x] `/api/offline-pack` paginates `saint_prayers` past 1,000 rows, includes `standaloneNovenas` and `standaloneNovenaProgress`, and `OfflineSyncProvider` flushes queued `'standalone_novena_day'` mutations on reconnect while preserving full Sign-Out purge.
**Verification:**
- [x] `npm run lint && npm run typecheck && npm test`
**Dependencies:** Task 24 *(disjoint from Tasks 26 & 27 — safe to parallelize via `/swarm`)*
**Files likely touched:**
- `src/lib/saints/queries.ts`
- `src/lib/saints/prayer-queries.ts`
- `src/lib/saints/novena-queries.ts`
- `src/lib/saints/user-actions.ts`
- `src/components/reader/NovenaTracker.tsx`
- `src/app/(reader)/prayers/novenas/[slug]/page.tsx`
- `src/app/(reader)/page.tsx`
- `src/components/reader/PrayersHubClient.tsx`
- `src/lib/offline/idb.ts`
- `src/app/api/offline-pack/route.ts`
- `src/components/reader/OfflineSyncProvider.tsx`
- `src/app/(reader)/layout.tsx`
**Estimated scope:** Large

### Task 26: `/admin/novenas` Curator CMS & 365-Day Catalog Ergonomics
**Description:** Build the responsive `/admin/novenas` CMS (`page.tsx`, `new/page.tsx`, `[id]/page.tsx`, `actions.ts`, and `StandaloneNovenaForm.tsx` with Split `>= 960px` / `Edit | Live Preview` `< 960px` and published slug locking) and wire `Novenas` nav, counts, and `+ Add Novena` CTA into `/admin` layout, overview dashboard, and `admin-queries.ts`. Scale reader & admin lists for 365-day catalogs: add 36-item pagination (*"Show more saints"*) and top-15 patronage chip capping (*"Show all patronages"* toggle, `>= 44px` tap targets) in `SaintsLibraryClient.tsx`, add Month filter, *"Missing portrait"* quick filter, and pagination in `AdminSaintsListClient.tsx`, and update `SaintForm.tsx` portrait helper copy to reflect optional portrait publishing.
**Acceptance criteria:**
- [x] Admin can create, draft, live-preview (desktop & mobile), publish, unpublish, and delete standalone novenas in `/admin/novenas` with slug locked once `published_at` is set; non-admins remain blocked by middleware, page guard, `requireAdmin()`, and RLS.
- [x] `SaintsLibraryClient.tsx` renders 36 saints per page with *"Show more saints"* and caps patronage chips to top 15 with an expand toggle; `AdminSaintsListClient.tsx` filters cleanly by month and missing portraits with pagination.
- [x] `SaintForm.tsx` allows publishing a saint without an uploaded portrait (displaying the Marian monogram hero in live preview) while preserving full `sharp` portrait upload & focal-point workflows when a photo is added.
**Verification:**
- [x] `npm run lint && npm run typecheck && npm test`
**Dependencies:** Task 24 *(disjoint from Tasks 25 & 27 — safe to parallelize via `/swarm`)*
**Files likely touched:**
- `src/app/admin/novenas/page.tsx`
- `src/app/admin/novenas/new/page.tsx`
- `src/app/admin/novenas/[id]/page.tsx`
- `src/app/admin/novenas/actions.ts`
- `src/components/admin/StandaloneNovenaForm.tsx`
- `src/app/admin/layout.tsx`
- `src/app/admin/page.tsx`
- `src/lib/saints/admin-queries.ts`
- `src/components/reader/SaintsLibraryClient.tsx`
- `src/components/admin/AdminSaintsListClient.tsx`
- `src/components/admin/SaintForm.tsx`
**Estimated scope:** Large

### Task 27: Expanded Public-Domain Daily Prayers (~24), Curated Novenas Seed & Local `mycatholic.life` Importer CLI
**Description:** Expand `SEED_DAILY_PRAYERS` in `src/lib/saints/seed-data.ts` from 12 to ~24 verified public-domain Catholic prayers across `morning`, `evening`, `devotion`, and `common`. Create `src/lib/saints/novena-seed-data.ts` containing the 5 core standalone novenas (*Sacred Heart of Jesus*, *Holy Spirit*, *Divine Mercy*, *Novena of Surrender*, *Our Lady of Perpetual Help*), ~15–20 curated saint/Marian novenas, and famous traditional public-domain saint prayers keyed by canonical slug; update `scripts/seed.ts` to seed them idempotently without deleting user novena progress. Build zero-new-dependency pure parser `src/lib/saints/mycatholic-parser.ts` (preserving canonical slugs `joseph`, `anthony`, `padre-pio`, `therese`, `francis`) and local CLI `scripts/import-mycatholic-saints.ts` (`"import:saints"` in `package.json`) supporting `--dry-run`, `--month=`, `--limit=`, `--status=published|draft`, `--from-file=<json>`, `--delay-ms=750`, `sharp` portrait normalization into `saint-portraits/<uuid>.jpg` with `null` fallback, `source_url` attribution, polite throttling (never bypassing CAPTCHA/anti-bot gates), and merging curated prayers/novenas safely.
**Acceptance criteria:**
- [x] `npm run seed` idempotently seeds ~24 public-domain daily prayers, 5 core standalone novenas, and curated saint prayers/novenas without wiping existing `user_novena_progress` or `user_standalone_novena_progress`.
- [x] `src/lib/saints/mycatholic-parser.ts` extracts liturgical calendar links and saint fields cleanly from HTML/JSON fixtures while preserving canonical slugs (`joseph`, `anthony`, `padre-pio`, `therese`, `francis`).
- [x] `npm run import:saints -- --dry-run --limit=5` (and `--from-file=<json>`) runs cleanly with zero new npm dependencies and zero verbatim third-party biographies committed to Git.
**Verification:**
- [x] `npm run seed`
- [x] `npm run import:saints -- --dry-run --limit=5`
- [x] `npm run lint && npm run typecheck && npm test`
**Dependencies:** Task 24 *(disjoint from Tasks 25 & 26 — safe to parallelize via `/swarm`; `package.json` updated centrally)*
**Files likely touched:**
- `src/lib/saints/seed-data.ts`
- `src/lib/saints/novena-seed-data.ts`
- `src/lib/saints/mycatholic-parser.ts`
- `scripts/seed.ts`
- `scripts/import-mycatholic-saints.ts`
- `package.json`
**Estimated scope:** Large

### Task 28: Milestone 7 Unit, RLS Integration & Playwright E2E Verification
**Description:** Author comprehensive unit tests (`tests/unit/mycatholic-parser.test.ts`, `tests/unit/standalone-novenas.test.tsx`), extend `tests/unit/admin-saint-schemas.test.ts` (optional portrait publish) and `tests/unit/saints-library-and-detail.test.tsx` (36-item pagination & top-15 patronage chip toggle), add PostgreSQL RLS and RPC assertions in `tests/integration/rls.test.ts` for `standalone_novenas`, `user_standalone_novena_progress`, and `get_standalone_novena_og_preview`, add Playwright E2E coverage in `e2e/` for `/prayers/novenas/[slug]` (signed-out OG gate + signed-in 9-day progress) and `/admin/novenas`, and run the complete verification gate.
**Acceptance criteria:**
- [x] Unit tests cover `mycatholic-parser`, standalone novena schemas/tracker/offline queue, optional-portrait publishing, Saints pagination/chip capping, and WCAG AA contrast (`tests/unit/contrast.test.ts` passes with zero `#d6a644` violations).
- [x] `tests/integration/rls.test.ts` proves `anon` cannot read `standalone_novenas`, non-admins cannot mutate `standalone_novenas`, `user_standalone_novena_progress` blocks draft novena UUIDs and isolates private intentions across users, and `get_standalone_novena_og_preview` skips drafts.
- [x] Playwright E2E verifies `/prayers/novenas/[slug]` (unauthenticated HTTP `200` OG gate + authenticated 9-day progress) and `/admin/novenas` CRUD without skipping or relaxing any existing assertions.
**Verification:**
- [x] `npm run lint && npm run typecheck && npm test`
- [x] `npx supabase db push --local && npm run seed && npm run test:rls`
- [x] `NO_PROXY=localhost,127.0.0.1,::1 npm run test:e2e && npm run build`
**Dependencies:** Tasks 25, 26, 27
**Files likely touched:**
- `tests/unit/mycatholic-parser.test.ts`
- `tests/unit/standalone-novenas.test.tsx`
- `tests/unit/admin-saint-schemas.test.ts`
- `tests/unit/saints-library-and-detail.test.tsx`
- `tests/integration/rls.test.ts`
- `e2e/reader-and-novena.spec.ts`
- `e2e/admin-cms.spec.ts`
**Estimated scope:** Medium

### Checkpoint 7: After Tasks 24–28
- [x] All 28 tasks (Milestones 1–7) and all 7 Success Criteria in `docs/spec/saintly-v1.md` verified and passing
- [x] Full unit, contrast, RLS integration, Playwright E2E, importer dry-run, and production build green
- [x] Ready for user review, commit, and Stage 2 launch

---

## Milestone 8: System Design & Performance Optimization (`perf/system-design`)

### Task 29: Production Baseline Measurement, Region Alignment Check & Side-by-Side Worktree Setup (Phase 0)
**Description:** Establish a clean, reproducible production baseline on `main` (and `perf/system-design` before edits) using `npm run build && npm run start` (and an optional `git worktree` on port `3000` vs `3001` for side-by-side comparison). Measure TTFB, per-route Auth/DB query counts, serialized RSC payload sizes, font/image transfer sizes, and Core Web Vitals (`LCP`, `INP`, `CLS`) across `/`, `/saints`, `/prayers`, `/saints/joseph`, and `/favourites`. Explicitly inspect and record **Vercel Function Region vs. Supabase Database Region** co-location (`sin1` ↔ `ap-southeast-1`, etc.) to rule out cross-region network RTT.
**Acceptance criteria:**
- [x] Baseline metrics (TTFB, Auth/DB call count per route, RSC payload bytes, precached font bytes, image bytes, Core Web Vitals) and Vercel ↔ Supabase region alignment are recorded in a reproducible report.
- [x] `main` remains untouched; `perf/system-design` is verified as the active work branch.
**Verification:**
- [x] `npm run build` succeeds and baseline measurements are captured against `next start`.
**Dependencies:** Checkpoint 7
**Files likely touched:**
- None (measurement, region verification & worktree setup only; optional scratch log in session scratch dir).
**Estimated scope:** Small

### Task 30: Per-Request Auth/Profile `cache()` Deduplication, Middleware Narrowing, List `prefetch={false}` & Query Diet (Phase 1)
**Description:** Wrap `createServerSupabaseClient()`, `getCurrentUser()`, and a unified `getCurrentUserProfile()` in React `cache()` (`src/lib/supabase/server.ts`, `src/lib/auth/guards.ts`, `src/lib/saints/queries.ts`) so `ReaderLayout`, `AdminLayout`, and page components share 1 Auth verification and 1 `profiles` query within a server render. Narrow `src/middleware.ts` matcher to skip `/api/og/**` and `/offline`. Set `prefetch={false}` on high-cardinality list `<Link>` items (`SaintsLibraryClient.tsx`, `PrayersHubClient.tsx`, `FavouriteButton.tsx`, `AdminSaintsListClient.tsx`, and Today's upcoming feasts list in `page.tsx`) while keeping default prefetching on `TabBar` tabs and Today's hero card. Trim list-query payloads: omit full `background` prose from `loadTodayScreenData` and `loadSaintsLibraryData` (using a concise excerpt/teaser), eliminate duplicated 11-column saint joins inside `loadPrayersHubData` (joining via a single saints map and paginating `saint_prayers` past 1,000 rows), and skip `todaySaint` lookup on `/favourites` when the user has saved saints.
**Acceptance criteria:**
- [x] Per-request `getUser()` and `profiles` calls drop from 2–4 down to 1 within SSR page renders, and high-cardinality list cards do not fire viewport prefetch Auth storms.
- [x] List endpoints (`/`, `/saints`, `/prayers`, `/favourites`) no longer fetch full `background` essays or duplicate saint columns across `saint_prayers` rows, while preserving identical UI output and `saints!inner` / `.eq('status', 'published')` invariants.
**Verification:**
- [x] `npm run lint && npm run typecheck && npm test && npm run build`
**Dependencies:** Task 29
**Files likely touched:**
- `src/lib/supabase/server.ts`
- `src/lib/auth/guards.ts`
- `src/middleware.ts`
- `src/app/(reader)/layout.tsx`
- `src/app/(reader)/page.tsx`
- `src/app/admin/layout.tsx`
- `src/lib/saints/queries.ts`
- `src/lib/saints/prayer-queries.ts`
- `src/lib/saints/novena-queries.ts`
- `src/components/reader/SaintsLibraryClient.tsx`
- `src/components/reader/PrayersHubClient.tsx`
- `src/components/reader/FavouriteButton.tsx`
- `src/components/admin/AdminSaintsListClient.tsx`
**Estimated scope:** Medium

### Task 31: Two-Tier Shared Catalog Cache (< 2 MB Lean Indexes + Per-Slug Keys via `unstable_cache`/`revalidateTag`) & Additive DB Migration (Phase 2)
**Description:** Separate shared published-only catalog reads (`saints`, `daily_prayers`, `saint_prayers`, `saint_novenas`, `standalone_novenas`) into a tagged server cache layer (`src/lib/saints/catalog-cache.ts` using `unstable_cache` + `revalidateTag` with a bounded `300s` TTL). To stay safely under Next.js's 2 MB Data Cache ceiling at 365+ saints, split cached keys strictly into **lean index keys** (`catalog:saints-index`, `catalog:daily-prayers-index`, `catalog:saint-prayers-index`, `catalog:saint-novenas-index`, `catalog:standalone-novenas-index` — metadata/excerpts only, zero full prose/prayer arrays/novena JSONB) and **per-slug detail keys** (`catalog:saint:<slug>`, `catalog:daily-prayer:<slug>`, `catalog:saint-prayer:<saintSlug>:<prayerSlug>`, `catalog:saint-novena:<slug>`, `catalog:standalone-novena:<slug>`). Invoke catalog cache helpers strictly *after* `getCurrentUser()` succeeds on authenticated routes using `createAdminSupabaseClient()` with hardcoded `.eq('status', 'published')` (falling back cleanly to the caller's `supabase` client when `SUPABASE_SERVICE_ROLE_KEY` is absent in unit tests), while keeping all user-specific tables (`profiles`, `user_favourites`, `user_novena_progress`, `user_standalone_novena_progress`) per-request and RLS-enforced. Wire `revalidateTag` into all `/admin` write actions. Add an additive SQL migration (`supabase/migrations/`) creating `saints_portrait_path_idx`, `saints_updated_at_idx`, `saints.portrait_has_thumb boolean not null default false`, and read-only `public.get_catalog_version()` RPC, and update `src/lib/supabase/database.types.ts` + RLS integration tests.
**Acceptance criteria:**
- [x] Authenticated reader requests reuse cached published catalog projections (all index entries `< 250 KB`, well below the 2 MB Data Cache ceiling) while unauthenticated Sign-In Gates still emit `X-Saintly-Auth: gate` with zero protected content leaked.
- [x] Admin publish/unpublish/edit/delete/reorder actions immediately invalidate affected cache tags via `revalidateTag`.
- [x] Additive migration applies cleanly (`npx supabase db push --local`) without breaking `main`; `npm run test:rls` passes 100%.
**Verification:**
- [x] `npx supabase db push --local && npm run test:rls`
- [x] `npm run lint && npm run typecheck && npm test && npm run build`
**Dependencies:** Task 30
**Files likely touched:**
- `supabase/migrations/*`
- `src/lib/supabase/database.types.ts`
- `src/lib/saints/catalog-cache.ts`
- `src/lib/saints/queries.ts`
- `src/lib/saints/prayer-queries.ts`
- `src/lib/saints/novena-queries.ts`
- `src/app/admin/saints/actions.ts`
- `src/app/admin/prayers/actions.ts`
- `src/app/admin/novenas/actions.ts`
- `tests/integration/rls.test.ts`
**Estimated scope:** Large

### Task 32: Instant Navigation (`loading.tsx`, `staleTimes`), Local Story/Prayers Tab Switch & Optimistic Novena/Favourite UX (Phase 3)
**Description:** Add lightweight `loading.tsx` skeletons under `src/app/(reader)/` (`/`, `/saints`, `/saints/[slug]`, `/prayers`, `/favourites`) so tab switches respond immediately. Enable `experimental.staleTimes.dynamic: 30` in `next.config.ts`. Switch **Story ↔ Prayers & Novenas** tabs (and the bottom `"Prayers and novenas"` CTA) inside `SaintDetailView.tsx` via local state + `window.history.replaceState` on normal clicks while keeping `<Link href>` intact for modifier-key clicks, accessibility, and direct `/saints/[slug]/prayers` SSR. Remove redundant client `router.refresh()` calls after Server Actions that already call `revalidatePath`, verify immediate `#fav-badge` synchronization in `TabBar.tsx` (via Server Action layout revalidation + optimistic badge delta if needed so `e2e/reader-and-novena.spec.ts` stays green), and make online `NovenaTracker.tsx` day toggles optimistic with rollback on error.
**Acceptance criteria:**
- [x] Switching between primary tabs shows instant skeleton feedback or cached transition; toggling **Story ↔ Prayers & Novenas** on `/saints/[slug]` switches instantaneously without a full server round-trip while preserving `<Link>` semantics.
- [x] Toggling a favourite or novena day online updates UI and `#fav-badge` immediately without firing a duplicate `router.refresh()` waterfall, and rolls back cleanly on server error.
**Verification:**
- [x] `npm run lint && npm run typecheck && npm test`
- [x] `NO_PROXY=localhost,127.0.0.1,::1 npm run test:e2e && npm run build`
**Dependencies:** Task 31 *(safe to parallelize with Tasks 33 & 34 if `next.config.ts` is coordinated)*
**Files likely touched:**
- `next.config.ts`
- `src/app/(reader)/loading.tsx`
- `src/app/(reader)/saints/loading.tsx`
- `src/app/(reader)/saints/[slug]/loading.tsx`
- `src/app/(reader)/prayers/loading.tsx`
- `src/app/(reader)/favourites/loading.tsx`
- `src/components/reader/SaintDetailView.tsx`
- `src/components/reader/FavouriteButton.tsx`
- `src/components/reader/NovenaTracker.tsx`
- `src/components/reader/TabBar.tsx`
**Estimated scope:** Medium

### Task 33: `ETag` / Cooldown Offline Pack Sync, Prompt First-Time Readiness & Scoped Idle Warming (Phase 4)
**Description:** Add `ETag` / `If-None-Match` (`304 Not Modified`) support to `GET /api/offline-pack` backed by `get_catalog_version()` + user progress/favourite state timestamps, and add a client-side sync cooldown (15–30 min) in `OfflineSyncProvider.tsx`. Ensure **prompt first-time offline readiness**: when IndexedDB has no cached pack yet (`!existingPack`), schedule sync promptly (capped `requestIdleCallback` timeout `<= 2000ms`), whereas repeat reloads with an existing pack defer via `requestIdleCallback` and honor the cooldown + `ETag`. Scope eager portrait warming to Today's saint + favourites (instead of 60 full-res portraits) and show `"Syncing offline changes…"` only when flushing real queued offline mutations.
**Acceptance criteria:**
- [x] First-time sign-in with empty IndexedDB populates `saintly-offline` promptly so immediate offline testing (`e2e/offline-and-signout.spec.ts`) passes reliably; repeat reloads return `304` or skip within cooldown without re-downloading 60 portraits.
- [x] Queued offline favourite/novena mutations flush immediately on reconnect and Sign Out purges all caches, IndexedDB, and user-scoped `localStorage`.
**Verification:**
- [x] `npm run lint && npm run typecheck && npm test`
- [x] `NO_PROXY=localhost,127.0.0.1,::1 npm run test:e2e && npm run build`
**Dependencies:** Task 31 *(safe to parallelize with Tasks 32 & 34)*
**Files likely touched:**
- `src/app/api/offline-pack/route.ts`
- `src/components/reader/OfflineSyncProvider.tsx`
- `src/lib/offline/idb.ts`
- `tests/unit/offline-pwa.test.tsx`
**Estimated scope:** Medium

### Task 34: `latin`+`latin-ext` `.woff2` Font Subsetting, `sharp` `256px` Thumbnails (Zero-404 + Backfill/Cleanup) & Main-Thread Polish (Phase 5)
**Description:** Replace the 5 full `@fontsource/eb-garamond` CSS imports in `src/app/layout.tsx` with `latin` + `latin-ext` `.woff2` subsets (or `next/font/google` `EB_Garamond`) to cut precached font payload by ~80%. Update `src/lib/saints/tint.ts`, `upload-portrait.ts`, `scripts/seed.ts`, and `scripts/upsert-saint.ts` to cap hero portraits at `<= 960px`, generate immutable `256px` `<uuid>-thumb.jpg` thumbnails in `saint-portraits`, and persist `saints.portrait_has_thumb = true`. Create an idempotent `scripts/backfill-thumbnails.ts` script for existing portraits and gate `SaintPortrait.tsx` list avatars on `portraitHasThumb === true` so thumbnail requests never emit speculative 404s. Update `removePortraitIfUnreferenced` (`src/app/admin/saints/actions.ts`) and `cleanupOrphanPortraitAction` (`src/app/admin/actions/upload-portrait.ts`) to delete both `<uuid>.jpg` and `<uuid>-thumb.jpg`. Pre-normalize search strings once + apply `useDeferredValue` in `SaintsLibraryClient.tsx`, `PrayersHubClient.tsx`, `AdminSaintsListClient.tsx`, and `SaintForm.tsx`; remove no-op `backdrop-blur-md` on opaque bars (`TabBar.tsx`, `PrayerReader.tsx`, `NovenaTracker.tsx`).
**Acceptance criteria:**
- [x] Production build precaches only `latin`/`latin-ext` `.woff2` fonts (dramatically reduced font payload).
- [x] Newly uploaded, seeded, and backfilled portraits generate `<uuid>-thumb.jpg` (`256px`) alongside `<uuid>.jpg` (`<= 960px`) with `portrait_has_thumb = true`; list cards render thumbnails with **zero 404s**, and portrait replace/delete cleans up both `<uuid>.jpg` and `<uuid>-thumb.jpg`.
- [x] Typing in Saints/Prayers/Admin search and editing in `SaintForm` stay responsive without main-thread stalls.
**Verification:**
- [x] `npm run lint && npm run typecheck && npm test`
- [x] `NO_PROXY=localhost,127.0.0.1,::1 npm run test:e2e && npm run build`
**Dependencies:** Task 31 *(safe to parallelize with Tasks 32 & 33)*
**Files likely touched:**
- `src/app/layout.tsx`
- `src/lib/saints/tint.ts`
- `src/app/admin/actions/upload-portrait.ts`
- `src/app/admin/saints/actions.ts`
- `src/components/reader/SaintPortrait.tsx`
- `src/components/reader/SaintsLibraryClient.tsx`
- `src/components/reader/PrayersHubClient.tsx`
- `src/components/admin/AdminSaintsListClient.tsx`
- `src/components/admin/SaintForm.tsx`
- `src/components/reader/TabBar.tsx`
- `src/components/reader/PrayerReader.tsx`
- `src/components/reader/NovenaTracker.tsx`
- `scripts/seed.ts`
- `scripts/upsert-saint.ts`
- `scripts/backfill-thumbnails.ts`
**Estimated scope:** Large

### Checkpoint 8: Performance & Side-by-Side Comparison Gate
- [x] Re-run production baseline measurements on `perf/system-design` and compare before/after numbers against `main`.
- [x] Run full verification suite: `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:rls`, `NO_PROXY=localhost,127.0.0.1,::1 npm run test:e2e`, and `npm run build`.
- [x] User compares `main` (port `3000` / live prod) vs `perf/system-design` (port `3001` / Vercel Preview) side-by-side and explicitly approves merging to `main` before deployment.

---

## Milestone 9: Public-Domain Saint Portrait Sourcing & Sync Pipeline

### Task 35: Wikimedia Commons / Wikidata License-Safe Portrait Library & Credits Sidecar
**Description:** Build `src/lib/saints/wikimedia-portraits.ts` with strict Wikimedia host allowlisting (`isAllowedWikimediaUrl`), HTML/entity stripping (`stripWikimediaHtml`), fail-closed license classification (`classifyWikimediaLicense` ranking `PD` > `CC0` > `CC BY` > `CC BY-SA` while rejecting `NonFree`, `Fair use`, `-NC`, `-ND`, `All rights reserved`, and unverified licenses), safe `1280px` raster `thumburl` selection (`selectBestDownloadUrl`), house-style attribution formatting (`formatPortraitCredit`), saint query & summary relevance matching (`buildSaintSearchQueries`, `isRelevantSaintSummary`), candidate scoring (`scorePortraitCandidate`), and XSS-safe local contact-sheet rendering (`renderPortraitReviewHtml`). Extend `src/lib/saints/local-portraits.ts` with Zod-validated `credits.json` manifest parsing (`parsePortraitCreditsManifest`, `lookupPortraitCredit`), and add comprehensive unit tests in `tests/unit/wikimedia-portraits.test.ts` and `tests/unit/local-portraits.test.ts`.
**Acceptance criteria:**
- [x] `classifyWikimediaLicense` accepts only `PD`, `CC0`, `CC BY`, and `CC BY-SA` (rejecting all `NonFree`, `Fair use`, `NC`, `ND`, GFDL-only, and missing/unknown licenses).
- [x] `selectBestDownloadUrl` rejects SVGs/GIFs/external hosts and selects `thumburl` for oversized museum scans or TIFFs.
- [x] `scorePortraitCandidate`, `formatPortraitCredit`, `buildSaintSearchQueries`, `isRelevantSaintSummary`, `renderPortraitReviewHtml`, and `local-portraits.ts` sidecar helpers pass unit tests with zero `any` types.
**Verification:**
- [x] `npm test` passes (`tests/unit/wikimedia-portraits.test.ts` and `tests/unit/local-portraits.test.ts`)
**Dependencies:** Checkpoint 8
**Files likely touched:**
- `src/lib/saints/wikimedia-portraits.ts`
- `src/lib/saints/local-portraits.ts`
- `tests/unit/wikimedia-portraits.test.ts`
- `tests/unit/local-portraits.test.ts`
**Estimated scope:** Medium

### Task 36: Portrait Finder CLI (`find:portraits`) & `upsert-saint.ts` Credits / `--no-calendar` Sync Upgrades
**Description:** Update `scripts/upsert-saint.ts` (preserving `--replace-prayers`) to add `--no-calendar` (keeping paused `tasks/saints-calendar.md` untouched), `--update-credits` (updating `portrait_credit`, `portrait_alt`, and `portrait_pos_x`/`portrait_pos_y` from `imports/portraits/credits.json` without re-uploading unchanged Storage objects), and automatic `credits.json` sidecar ingestion during `--sync-portraits` and `--file=` upserts. Create `scripts/find-portraits.ts` (`"find:portraits"` in `package.json`) supporting `--month`, `--slug`, `--limit`, `--include-existing`, `--download`, `--promote`, `--pos`, and `--dry-run`, discovering candidates across English Wikipedia, Wikidata (`P18`/`P373`), and Wikimedia Commons (`imageinfo` + `extmetadata`), validating downloaded magic bytes, generating gitignored `imports/portrait-candidates/candidates.json` + `review.html`, and promoting approved picks into `imports/portraits/` + `credits.json`. Update `imports/portraits/README.md`.
**Acceptance criteria:**
- [x] `scripts/upsert-saint.ts` preserves `--replace-prayers`, supports `--no-calendar` and `--update-credits`, and merges `credits.json` metadata cleanly.
- [x] `scripts/find-portraits.ts` searches politely with a descriptive `User-Agent`, aborts cleanly on HTTP 403/429 without bypassing protections, validates downloaded image magic bytes, and promotes reviewed picks into `imports/portraits/` + `credits.json`.
- [x] `package.json` exposes `find:portraits` and `imports/portraits/README.md` documents the sourcing workflow.
**Verification:**
- [x] `npm run lint && npm run typecheck && npm test`
**Dependencies:** Task 35
**Files likely touched:**
- `scripts/upsert-saint.ts`
- `scripts/find-portraits.ts`
- `package.json`
- `imports/portraits/README.md`
**Estimated scope:** Medium

### Task 37: Local December Portrait Sync, Public-Domain Sourcing, Visual Verification & Full Gate
**Description:** Visually inspect the 9 ready local portraits in `imports/portraits/` (recording St. John of the Cross `12-14.webp` focal point and any other needed adjustments in `credits.json`) and sync them into local Supabase (`http://127.0.0.1:54321`) with `--no-calendar`. Run `npm run find:portraits -- --month=12 --download` for the remaining 9 missing December saints, visually inspect every downloaded candidate for authentic saint likeness, quality, framing, and verified open license, promote only approved candidates, and sync them locally (leaving any saint with no acceptable Wikimedia artwork cleanly on the Marian monogram fallback). Verify Storage objects and DB metadata, run the full static/test/build gate, confirm Git hygiene (`tasks/saints-calendar.md` untouched and zero images tracked), and update `handoff.md`.
**Acceptance criteria:**
- [x] All 9 ready local portraits and visually approved public-domain December portraits are attached in local Supabase with `<uuid>.jpg` + `<uuid>-thumb.jpg` in `saint-portraits`, luminance-clamped tints, accurate focal points, and `portrait_credit` metadata; remaining saints without acceptable artwork stay cleanly on the Marian monogram fallback.
- [x] Fallback UI (`SaintPortrait.tsx`, `SaintDetailView.tsx`, `/api/og/saint/[slug]/route.tsx`), `tasks/saints-calendar.md`, and `.agents/skills/add-saint/SKILL.md` remain untouched.
- [x] `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` all pass; `git status --short` shows zero tracked media or `credits.json`; `handoff.md` is updated for user review & commit.
**Verification:**
- [x] Local Supabase Storage & `saints` table verification query
- [x] `npm run lint && npm run typecheck && npm test && npm run build`
**Dependencies:** Task 36
**Files likely touched:**
- `src/lib/saints/wikimedia-portraits.ts` *(if generic query/relevance refinements are needed)*
- `tests/unit/wikimedia-portraits.test.ts`
- `tasks/plan.md`
- `tasks/todo.md`
- `handoff.md`
**Estimated scope:** Medium

### Checkpoint 9: After Tasks 35–37
- [x] `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` pass cleanly after final edits
- [x] Local December saints portrait sync & sourcing verified in local Supabase + Storage (zero hotlinked Wikimedia URLs, zero AI art, fallback UI untouched)
- [x] `tasks/saints-calendar.md` untouched and zero third-party media tracked in Git; `handoff.md` updated and ready for user review & commit
