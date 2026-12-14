# SAINTLY — Session Handoff

## 1. Read First (Required Documentation Before Any Work)

Before making any edits, spawning `/swarm` workers, or creating commits, read these files in order:

1. `AGENTS.md` — mandatory coding conventions, verification commands (`npm run lint`, `npm run typecheck`, `npm test`, `npm run test:rls`, `npm run test:e2e`, `npm run build`), security invariants, `/swarm` orchestration rules, and review-gate commit + `handoff.md` protocol.
2. `tasks/plan.md` and `tasks/todo.md` — complete Milestones 1–8 roadmap, dependency graph, and Task 29–34 acceptance criteria.
3. `docs/spec/saintly-v1.md` (**Section 10: System Design & Performance Architecture (Milestone 8)**, plus **Section 2**, **Section 5**, and **Section 7** as needed for the active task) and `docs/intent/saintly.md`.
4. Pattern files in `src/` for the next parallelizable tasks (**Tasks 32, 33, 34 — Phases 3–5**):
   - **Task 32:** `next.config.ts`, `src/components/reader/SaintDetailView.tsx`, `src/components/reader/FavouriteButton.tsx`, `src/components/reader/NovenaTracker.tsx`, `src/components/reader/TabBar.tsx`, `src/app/(reader)/layout.tsx`.
   - **Task 33:** `src/app/api/offline-pack/route.ts`, `src/components/reader/OfflineSyncProvider.tsx`, `src/lib/offline/idb.ts`, `tests/unit/offline-pwa.test.tsx`.
   - **Task 34:** `src/app/layout.tsx`, `src/lib/saints/tint.ts`, `src/app/admin/actions/upload-portrait.ts`, `src/app/admin/saints/actions.ts`, `src/components/reader/SaintPortrait.tsx`, `scripts/seed.ts`, `scripts/upsert-saint.ts`.

> **On-Hold / Ignored Workflows:** `.agents/skills/add-saint/SKILL.md` and `tasks/saints-calendar.md` are **paused and ignored by all agents** until the user requests reworking the skill calendar workflow. Do not invoke `/add-saint` or modify `tasks/saints-calendar.md`.

---

## 2. Current Project & Review/Git State

- **Active Branch:** `perf/system-design` (branched from `main` at `d3da99f`; **`main` remains untouched** as the production/baseline branch for side-by-side comparison).
- **Active Milestone:** Milestone 8 — *System Design & Performance Optimization* (`tasks/todo.md` **Tasks 29–31 Complete**; Tasks 32–34 & Checkpoint 8 queued).
- **Review / Git State:** `Committed & clean — ready for Tasks 32–34`.
- **Completed & Committed:**
  - `main`: Milestones 1–7 (`d3da99f`).
  - `perf/system-design`: Milestone 8 spec/roadmap (`d0fe48a`), session handoff (`04c028f`), Tasks 30–31 request deduplication, query diet, two-tier catalog cache & additive DB migration (`1d66aea`).
- **Tasks 29–31 Verification Status:**
  - `npx supabase db push --local` (BypassSandbox): passed (`20261214000001_perf_indexes_thumb_flag_and_catalog_version.sql` applied; local DB up to date)
  - `npm run test:rls`: passed (1 file, 8 tests)
  - `npm run lint`: passed (0 errors)
  - `npm run typecheck`: passed (0 errors)
  - `npm test`: passed (27 files, 214 tests)
  - `npm run build`: passed

---

## 3. Where & What to Work On Next

### Next Unblocked Tasks (Parallelizable `/swarm` Batch)
- **Tasks 32, 33, and 34 (Phases 3–5)** are unblocked and parallelized across 3 `/swarm` workers (`workspace: "share"`), with strict disjoint file ownership and coordinator integration of `FavouriteButton.tsx` (`FavouriteSaintCard`) and `package.json`:
  - **Worker 1 (`nav-ux`) — Task 32 (Phase 3: Instant Navigation & Optimistic UX):**
    - Owns `next.config.ts` (`experimental.staleTimes.dynamic: 30`), `src/app/(reader)/loading.tsx`, `src/app/(reader)/saints/loading.tsx`, `src/app/(reader)/saints/[slug]/loading.tsx`, `src/app/(reader)/prayers/loading.tsx`, `src/app/(reader)/favourites/loading.tsx`, `src/lib/saints/favourite-events.ts`, `src/components/reader/SaintDetailView.tsx` (local Story <-> Prayers & Novenas tab switch + `window.history.replaceState` preserving `<Link>` semantics), `src/components/reader/FavouriteButton.tsx`, `src/components/reader/NovenaTracker.tsx` (optimistic day toggles with rollback + drop redundant `router.refresh()`), `src/components/reader/TabBar.tsx` (live `#fav-badge` sync + `backdrop-blur-md` cleanup), and Phase 3 unit tests.
  - **Worker 2 (`offline-sync`) — Task 33 (Phase 4: `ETag` / Cooldown Offline Pack Sync & Scoped Idle Warming):**
    - Owns `src/app/api/offline-pack/route.ts` (`ETag`/`If-None-Match` `304` backed by `get_catalog_version()` + user progress/favourite state), `src/components/reader/OfflineSyncProvider.tsx` (prompt first-time sync when `!existingPack` with `<= 2000ms` idle timeout; 20 min cooldown + `ETag` on repeat loads; warm Today's saint + favourites only; show `"Syncing offline changes…"` only for real queued mutations), `src/lib/offline/idb.ts`, and `tests/unit/offline-pwa.test.tsx`.
  - **Worker 3 (`assets-polish`) — Task 34 (Phase 5: Font Subsetting, `sharp` `256px` Thumbnails & Main-Thread Polish):**
    - Owns `src/app/fonts.css`, `src/app/layout.tsx` (`latin`+`latin-ext` `.woff2` subsets), `src/lib/saints/format.ts` (client-safe thumbnail path helpers), `src/lib/saints/tint.ts` (`<= 960px` hero + `256px` `<uuid>-thumb.jpg`), `src/app/admin/actions/upload-portrait.ts` & `src/app/admin/saints/actions.ts` (set `portrait_has_thumb`, delete both `<uuid>.jpg` and `<uuid>-thumb.jpg` on replace/delete/orphan cleanup), `src/components/reader/SaintPortrait.tsx` (gate `-thumb.jpg` strictly on `portraitHasThumb === true` for zero 404s), `catalog-cache.ts` / `queries.ts` / `prayer-queries.ts` / `novena-queries.ts` / `admin/saints/page.tsx`, `scripts/seed.ts`, `scripts/upsert-saint.ts`, `scripts/import-mycatholic-saints.ts`, `scripts/backfill-thumbnails.ts`, `SaintsLibraryClient.tsx`, `PrayersHubClient.tsx`, `AdminSaintsListClient.tsx`, `SaintForm.tsx` / `MobileSaintPreview.tsx` (`useDeferredValue` + pre-normalized search), `PrayerReader.tsx` (`backdrop-blur-md` removal), and Phase 5 unit tests.
  - **Verification:** `npm run lint && npm run typecheck && npm test && NO_PROXY=localhost,127.0.0.1,::1 npm run test:e2e && npm run build`.

### Key Watchouts
- Keep `src/lib/saints/catalog-helpers.ts` and `src/lib/saints/format.ts` pure (never import `catalog-cache.ts`, `tint.ts` / `sharp`, `@/lib/supabase/admin`, or `next/cache` into `'use client'` modules).
- Never merge `perf/system-design` into `main` or push to production until the user has compared `main` vs `perf/system-design` side-by-side (`cynthia-main-baseline` on `:3000` vs `cynthia` on `:3001` or Vercel Preview) and explicitly approved publishing.
- Also confirm/pin Vercel Function region to `sin1` (Singapore) to match Supabase `ap-southeast-1` before evaluating live Vercel latency.
- On Windows hosts with `http_proxy`/`https_proxy` set, pass `NO_PROXY=localhost,127.0.0.1,::1` when running `npm run test:e2e`.
