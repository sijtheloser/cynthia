# SAINTLY — Session Handoff

## 1. Read First (Required Documentation Before Any Work)

Before making any edits, spawning `/swarm` workers, or creating commits, read these files in order:

1. `AGENTS.md` — mandatory coding conventions, verification commands (`npm run lint`, `npm run typecheck`, `npm test`, `npm run test:rls`, `npm run test:e2e`, `npm run build`), security invariants, `/swarm` orchestration rules, and review-gate commit + `handoff.md` protocol (including technical repo docs vs. plain-English chat replies).
2. `tasks/plan.md` and `tasks/todo.md` — complete Milestones 1–8 roadmap, dependency graph, and Checkpoint 8 acceptance criteria.
3. `docs/spec/saintly-v1.md` (**Section 10: System Design & Performance Architecture (Milestone 8)**, plus **Section 2**, **Section 5**, and **Section 7** as needed for Checkpoint 8) and `docs/intent/saintly.md`.
4. Key files from Phases 3–5 (`perf/system-design`) for Checkpoint 8 comparison & review:
   - **Phase 3 (Navigation & Optimistic UX):** `next.config.ts`, `src/app/(reader)/(today)/loading.tsx`, `src/app/(reader)/saints/(index)/loading.tsx`, `src/app/(reader)/saints/[slug]/(detail)/loading.tsx`, `src/app/(reader)/prayers/(index)/loading.tsx`, `src/app/(reader)/favourites/loading.tsx`, `src/lib/saints/favourite-events.ts`, `src/components/reader/TabBar.tsx`, `src/components/reader/SaintDetailView.tsx`, `src/components/reader/FavouriteButton.tsx`, `src/components/reader/NovenaTracker.tsx`.
   - **Phase 4 (Offline Sync & Warming):** `src/app/api/offline-pack/route.ts`, `src/lib/offline/idb.ts`, `src/components/reader/OfflineSyncProvider.tsx`.
   - **Phase 5 (Fonts, Thumbnails & Main Thread):** `src/app/fonts.css`, `src/app/layout.tsx`, `src/lib/saints/format.ts`, `src/lib/saints/tint.ts`, `src/app/admin/actions/upload-portrait.ts`, `src/app/admin/saints/actions.ts`, `src/components/reader/SaintPortrait.tsx`, `scripts/backfill-thumbnails.ts`, `src/lib/saints/catalog-helpers.ts`.

> **On-Hold / Ignored Workflows:** `.agents/skills/add-saint/SKILL.md` and `tasks/saints-calendar.md` are **paused and ignored by all agents** until the user requests reworking the skill calendar workflow. Do not invoke `/add-saint` or modify `tasks/saints-calendar.md`.

---

## 2. Current Project & Review/Git State

- **Active Branch:** `perf/system-design` (branched from `main` at `d3da99f`; **`main` remains untouched** as the production/baseline branch for side-by-side comparison).
- **Active Milestone:** Milestone 8 — *System Design & Performance Optimization* (`tasks/todo.md` **Tasks 29–34 Complete**; **Checkpoint 8** queued next).
- **Review / Git State:** `Committed & clean — ready for Checkpoint 8`.
- **Completed & Committed:**
  - `main`: Milestones 1–7 (`d3da99f`).
  - `perf/system-design`: Milestone 8 spec/roadmap (`d0fe48a`), session handoff (`04c028f`), Tasks 30–31 request deduplication, query diet, two-tier catalog cache & additive DB migration (`1d66aea`), Tasks 29–31 tracking commit (`b38908b`), Tasks 32–34 instant navigation, `ETag` offline sync, font subsets & thumbnails (`7d644e8`).
- **Tasks 32–34 Verification Status (All Green):**
  - `npm run lint`: passed (0 errors)
  - `npm run typecheck`: passed (0 errors)
  - `npm test`: passed (29 files, 233 tests)
  - `npm run build` (`BypassSandbox: true` after transient Windows sandbox `EPERM` on `.next` mkdir): passed; `.next/static/media` and `public/sw.js` precache only the 10 `latin` + `latin-ext` `.woff2` font files
  - `npm run seed`: passed (5 saints, 24 daily prayers, 5 standalone novenas)
  - `npm run backfill:thumbnails -- --dry-run`: passed (`4 succeeded, 0 failed` for pre-existing local saints without thumbs)
  - `npm run test:rls`: passed (1 file, 8 tests)
  - `NO_PROXY=localhost,127.0.0.1,::1 npm run test:e2e` (`BypassSandbox: true` for Cloudflare Turnstile): passed (13/13 Playwright E2E tests)

---

## 3. Where & What to Work On Next

### Next Unblocked Milestone Gate
- **Checkpoint 8 — Performance & Side-by-Side Comparison Gate (`tasks/todo.md`):**
  1. Re-run production baseline measurements (`npm run build && npm run start`) on `perf/system-design` and compare TTFB, per-route Auth/DB query counts, serialized RSC payload sizes, precached font/image bytes, and Core Web Vitals (`LCP`, `INP`, `CLS`) across `/`, `/saints`, `/prayers`, `/saints/joseph`, and `/favourites` against `main` (`d3da99f`).
  2. Optionally backfill existing production/local portraits using `npm run backfill:thumbnails` (after running `npx supabase db push` on target DB).
  3. Present side-by-side comparison (`main` vs `perf/system-design`) and wait for explicit user approval before merging `perf/system-design` into `main` or pushing.

### Key Watchouts
- Scoped route groups (`(today)`, `saints/(index)`, `saints/[slug]/(detail)`, `prayers/(index)`) intentionally isolate `loading.tsx` skeletons from sibling/descendant `[slug]` routes so `notFound()` continues returning true HTTP `404` (verified by `e2e/admin-cms.spec.ts:340`).
- Keep `src/lib/saints/catalog-helpers.ts` and `src/lib/saints/format.ts` pure (never import `catalog-cache.ts`, `tint.ts` / `sharp`, `@/lib/supabase/admin`, or `next/cache` into `'use client'` modules).
- Never merge `perf/system-design` into `main` or push to production until the user compares `main` vs `perf/system-design` side-by-side and explicitly approves merging/publishing.
- Confirm/pin Vercel Function region to `sin1` (Singapore) to match Supabase `ap-southeast-1` before evaluating live Vercel latency.
- On Windows hosts with `http_proxy`/`https_proxy` set, pass `NO_PROXY=localhost,127.0.0.1,::1` when running `npm run test:e2e` (and run E2E outside sandbox if `auth-and-og.spec.ts` loads `challenges.cloudflare.com`).
