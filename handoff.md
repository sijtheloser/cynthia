# SAINTLY — Session Handoff

## 1. Read First (Required Documentation Before Any Work)

Before making any edits, spawning `/swarm` workers, or creating commits, read these files in order:

1. `AGENTS.md` — mandatory coding conventions, verification commands (`npm run lint`, `npm run typecheck`, `npm test`, `npm run test:rls`, `npm run test:e2e`, `npm run build`), security invariants, `/swarm` orchestration rules, and review-gate commit + `handoff.md` protocol.
2. `tasks/plan.md` and `tasks/todo.md` — complete Milestones 1–8 roadmap, dependency graph, and Task 29–34 acceptance criteria.
3. `docs/spec/saintly-v1.md` (**Section 10: System Design & Performance Architecture (Milestone 8)**, plus **Section 5** and **Section 7** as needed for the active task) and `docs/intent/saintly.md`.
4. Relevant existing `src/` files for the active task (e.g., `src/middleware.ts`, `src/lib/auth/guards.ts`, `src/lib/supabase/server.ts`, `src/lib/saints/queries.ts`, `src/lib/saints/prayer-queries.ts`, `src/app/api/offline-pack/route.ts`, `src/components/reader/OfflineSyncProvider.tsx`).

> **On-Hold / Ignored Workflows:** `.agents/skills/add-saint/SKILL.md` and `tasks/saints-calendar.md` are **paused and ignored by all agents** until the user requests reworking the skill calendar workflow. Do not invoke `/add-saint` or modify `tasks/saints-calendar.md`.

---

## 2. Current Project & Review/Git State

- **Active Branch:** `perf/system-design` (branched from `main` at `d3da99f`; **`main` remains untouched** as the production/baseline branch for side-by-side comparison).
- **Active Milestone:** Milestone 8 — *System Design & Performance Optimization* (`tasks/todo.md` **Tasks 29–34 & Checkpoint 8** — **not started yet**).
- **Completed & Committed:**
  - `main`: Milestones 1–7 (`d3da99f` and earlier commits).
  - `perf/system-design`: Milestone 8 architecture spec (`docs/spec/saintly-v1.md` Section 10), roadmap (`tasks/plan.md`, `tasks/todo.md`), and `/add-saint` + calendar pause notices (`AGENTS.md`, `.agents/skills/add-saint/SKILL.md`, `tasks/saints-calendar.md`) committed at `d0fe48a`.
- **Review / Git State:** `Committed & clean — ready for Task 29 (Phase 0)`
- **Gate:** Do **not** begin code changes until the user explicitly instructs proceeding to **Task 29 (Phase 0 — Production Baseline Measurement & Region Alignment Check)**.

---

## 3. Where & What to Work On Next

### Ready State
- Documentation commits on `perf/system-design` are complete; awaiting explicit user instruction to begin **Task 29**.

### Next Unblocked Task (Once User Approves)
- **Task 29: Production Baseline Measurement, Region Alignment Check & Side-by-Side Worktree Setup (Phase 0)**
  - Run `npm run build` and `npm run start` (optionally with a `git worktree` for `main` on `:3000` vs `perf/system-design` on `:3001`) to record baseline TTFB, Auth/DB query counts, RSC payload sizes, font/image transfer sizes, Core Web Vitals (`LCP`, `INP`, `CLS`), and **Vercel ↔ Supabase region co-location** before any code edits.
- **Followed sequentially by:**
  - **Task 30 (Phase 1):** React `cache()` deduplication (`createServerSupabaseClient`, `getCurrentUser`, `getCurrentUserProfile`), `middleware.ts` matcher narrowing, `prefetch={false}` on high-cardinality list links, and list-query payload trimming.
  - **Task 31 (Phase 2):** Two-tier catalog cache (`unstable_cache` + `revalidateTag` split into lean `< 2 MB` catalog indexes + per-slug detail keys behind `getCurrentUser()` with `service_role` + test fallback; dynamic RLS for user state) + additive DB migration (`saints_portrait_path_idx`, `saints_updated_at_idx`, `saints.portrait_has_thumb`, `get_catalog_version()` RPC).
- **Then safe to parallelize via `/swarm` (`workspace: "share"`):**
  - **Task 32 (Phase 3):** `loading.tsx` skeletons, `staleTimes.dynamic`, local Story/Prayers tab switch (`<Link>` + `history.replaceState`), removing redundant `router.refresh()` while preserving `#fav-badge` sync, and optimistic Novena day toggles.
  - **Task 33 (Phase 4):** `ETag` / cooldown on `/api/offline-pack`, prompt first-time readiness (`!existingPack`), idle-deferred sync, and scoped portrait warming.
  - **Task 34 (Phase 5):** `latin`+`latin-ext` `.woff2` font subsetting, `sharp` `960px` hero + `256px` `<uuid>-thumb.jpg` thumbnails gated by `portrait_has_thumb` (zero 404s) + backfill/orphan cleanup, pre-normalized search + `useDeferredValue`, and removing no-op `backdrop-blur-md`.

### Key Watchouts
- Never merge `perf/system-design` into `main` or push to production until the user has compared `main` vs `perf/system-design` side-by-side and explicitly approved publishing.
- Keep `unstable_cache` entries strictly under Next.js's 2 MB ceiling, gated behind `getCurrentUser()` on authenticated routes, and never cache draft rows or user-private data.
- On Windows hosts with `http_proxy`/`https_proxy` set, pass `NO_PROXY=localhost,127.0.0.1,::1` when running `npm run test:e2e`.
