# SAINTLY — Session Handoff

## 1. Read First (Required Documentation Before Any Work)

Before making any edits, spawning `/swarm` workers, or creating commits, read these files in order:

1. `AGENTS.md` — mandatory coding conventions, verification commands (`npm run lint`, `npm run typecheck`, `npm test`, `npm run test:rls`, `npm run test:e2e`, `npm run build`), security invariants, `/swarm` orchestration rules, and review-gate commit + `handoff.md` protocol (including technical repo docs vs. plain-English chat replies).
2. `tasks/plan.md` and `tasks/todo.md` — complete Milestones 1–8 roadmap, dependency graph, and Checkpoint 8 completion state.
3. `docs/spec/saintly-v1.md` (**Section 10: System Design & Performance Architecture (Milestone 8)**, plus **Section 2**, **Section 5**, and **Section 7**) and `docs/deployment-runbook.md`.

> **On-Hold / Ignored Workflows:** `.agents/skills/add-saint/SKILL.md` and `tasks/saints-calendar.md` are **paused and ignored by all agents** until the user requests reworking the skill calendar workflow. Do not invoke `/add-saint` or modify `tasks/saints-calendar.md`.

---

## 2. Current Project & Review/Git State

- **Active Branch:** `main` (fast-forward merged from `origin/perf/system-design` at `fd30e6a` on top of `d3da99f`, followed by Checkpoint 8 tracking commits and push to `origin/main`).
- **Active Milestone:** **Milestone 8 — System Design & Performance Optimization** complete (all Milestones 1–8 / Tasks 1–34 / Checkpoints 1–8 complete).
- **Review / Git State:** `Committed, pushed & clean on origin/main — ready for next milestone`.
- **Merged Milestone 8 Commits (`d0fe48a..fd30e6a` + tracking):**
  - `d0fe48a`: Milestone 8 performance architecture spec and paused `add-saint` workflow
  - `04c028f`: Milestone 8 session handoff
  - `1d66aea`: Request deduplication, query diet, and two-tier catalog cache (`Tasks 30–31`)
  - `b38908b`: Milestone 8 Tasks 29–31 tracking update
  - `7d644e8`: Instant navigation (`loading.tsx`, `staleTimes`), `ETag` offline sync, `latin`/`latin-ext` `.woff2` subsets, and `256px` thumbnails (`Tasks 32–34`)
  - `26c772d`: Milestone 8 Tasks 32–34 tracking & `AGENTS.md` update
  - `e1d872f`: `vercel.json` `sin1` region pin matching `ap-southeast-1` Supabase
  - `fd30e6a`: Checkpoint 8 side-by-side comparison and Vercel Preview handoff
  - `97a3267`: Checkpoint 8 completion update in `tasks/todo.md`, `tasks/plan.md`, and `handoff.md`
  - Plus the Milestone 8 production push & branch cleanup tracking commit on `main`.
- **Branch & Stash Cleanup:** Local and remote `perf/system-design` deleted, and temporary `.gitignore` stash (`pre-merge: local .gitignore revert of saintly-ops`) dropped.
- **Verification Results on `main` (Post-Merge):**
  - `npm run lint`: passed (0 errors)
  - `npm run typecheck`: passed (0 errors)
  - `npm test`: passed (29 files, 233/233 tests)
  - `npm run build`: passed (clean production Next.js + Serwist `/sw.js` build)
  - `npm run test:rls` (1 file, 8/8 tests) and `NO_PROXY=localhost,127.0.0.1,::1 npm run test:e2e` (13/13 Playwright tests) passed at Checkpoint 8 on `perf/system-design` prior to adding `vercel.json`.
- **Live & Local Database Status:**
  - Linked live Supabase (`ap-southeast-1`): additive migration `20261214000001_perf_indexes_thumb_flag_and_catalog_version.sql` applied cleanly via `npx supabase db push --yes`.
  - Local Supabase (`http://127.0.0.1:54321`): `npx supabase db push --local` up to date; `npm run seed` (`5 saints, 24 daily prayers, 5 standalone novenas`); `npm run backfill:thumbnails` (`Backfill complete: 4 succeeded, 0 failed`).

---

## 3. Where & What to Work On Next

1. **Optional Live Thumbnail Backfill:**
   - Existing live saint portraits safely fall back to full-size images (`portrait_has_thumb = false`, zero `404`s) until `npm run backfill:thumbnails` is run once from an untracked shell pointed at live Supabase (`NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`).
2. **Next Feature / Milestone:**
   - All v1 + Milestone 8 work is complete and pushed to `origin/main`; no open tasks remain in `tasks/todo.md`. Ready for the next user-directed feature or milestone.
