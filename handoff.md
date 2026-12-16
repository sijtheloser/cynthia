# SAINTLY — Session Handoff

## 1. Read First (Required Documentation Before Any Work)

Before making any edits, spawning `/swarm` workers, or creating commits, read these files in order:

1. `AGENTS.md` — mandatory coding conventions, verification commands (`npm run lint`, `npm run typecheck`, `npm test`, `npm run test:rls`, `npm run test:e2e`, `npm run build`), security invariants, `/swarm` orchestration rules, and review-gate commit + `handoff.md` protocol (including technical repo docs vs. plain-English chat replies).
2. `tasks/plan.md` and `tasks/todo.md` — complete Milestones 1–8 roadmap, dependency graph, and Checkpoint 8 acceptance criteria.
3. `docs/spec/saintly-v1.md` (**Section 10: System Design & Performance Architecture (Milestone 8)**, plus **Section 2**, **Section 5**, and **Section 7**) and `docs/deployment-runbook.md`.
4. Checkpoint 8 comparison artifacts in conversation scratch:
   - `C:\Users\Kento\.gemini\antigravity-cli\brain\aaab24b8-4782-47a9-9abf-e233f77c036b\scratch\checkpoint8-report.md`
   - `C:\Users\Kento\.gemini\antigravity-cli\brain\aaab24b8-4782-47a9-9abf-e233f77c036b\scratch\checkpoint8-results.json`

> **On-Hold / Ignored Workflows:** `.agents/skills/add-saint/SKILL.md` and `tasks/saints-calendar.md` are **paused and ignored by all agents** until the user requests reworking the skill calendar workflow. Do not invoke `/add-saint` or modify `tasks/saints-calendar.md`.

---

## 2. Current Project & Review/Git State

- **Active Branch:** `perf/system-design` (branched from `main` at `d3da99f`; **`main` remains completely untouched**).
- **Active Milestone:** Milestone 8 — *System Design & Performance Optimization* (`tasks/todo.md` Tasks 29–34 complete; **Checkpoint 8 automated verification, side-by-side comparison, `sin1` region pin, and live additive migration complete**).
- **Review / Git State:** `Committed & pushed to origin/perf/system-design — pending user Vercel Preview comparison & merge approval (main untouched at d3da99f)`.
- **Completed & Committed:**
  - `main`: Milestones 1–7 (`d3da99f`).
  - `perf/system-design`: Milestone 8 spec/roadmap (`d0fe48a`), session handoff (`04c028f`), Tasks 30–31 (`1d66aea`, `b38908b`), Tasks 32–34 (`7d644e8`, `26c772d`), `vercel.json` `sin1` region pin (`e1d872f`), plus this Checkpoint 8 tracking & handoff commit.
- **Live & Local Database Status:**
  - Linked live Supabase (`ap-southeast-1`): additive migration `20261214000001_perf_indexes_thumb_flag_and_catalog_version.sql` applied cleanly via `npx supabase db push --yes` (backward-compatible with `main`).
  - Local Supabase (`http://127.0.0.1:54321`): `npx supabase db push --local` up to date; `npm run seed` (`5 saints, 24 daily prayers, 5 standalone novenas`); `npm run backfill:thumbnails` (`Backfill complete: 4 succeeded, 0 failed`; `--dry-run` confirmed `0` remaining).
- **Full Checkpoint 8 Verification Status (All Green on `perf/system-design` including `vercel.json`):**
  - `npm run lint`: passed (0 errors)
  - `npm run typecheck`: passed (0 errors)
  - `npm test`: passed (29 files, 233/233 tests)
  - `npm run test:rls`: passed (1 file, 8/8 tests — verified prior to adding `vercel.json`)
  - `npm run build`: passed (`.next/static/media`: 10 `.woff2` files, `406,668` bytes; `public/sw.js`: `45,301` bytes, 83 precache entries, `1,806,154` B measured across matched files in bench)
  - `NO_PROXY=localhost,127.0.0.1,::1 npm run test:e2e`: passed (13/13 Playwright E2E tests, 0 skipped/relaxed assertions — verified prior to adding `vercel.json`)

### Side-by-Side Comparison (`main` `d3da99f` vs. `perf/system-design` `26c772d`)

Measured sequentially against local Supabase (`http://127.0.0.1:54321`) with `next start` (`main` on `:3000`, `perf/system-design` on `:3001`), using a seeded reader account with 1 saved favourite (`joseph`) and 1 active novena (`joseph`, day 1) on a `390x844` mobile viewport:

| Area / Route | `main` (`d3da99f`) | `perf/system-design` (`26c772d`) | Delta / Outcome |
| --- | --- | --- | --- |
| `.next/static/media` fonts | 70 files (`35 woff2` + `35 woff`), `1,557,300 B` | 10 files (`10 woff2`, `0 woff`), `406,668 B` | **-60 files (-85.7%)**, **-1,150,632 B (-73.9%)** |
| `public/sw.js` precache | 137 entries (70 font / 67 non-font), `3,251,502 B` disk | 83 entries (10 font / 73 non-font), `1,806,154 B` disk | **-54 entries (-39.4%)**, **-1,445,348 B (-44.5%)** |
| Portrait thumbnails (`saint-portraits`) | 9 full `.jpg` (`avg 98,263 B`) | 9 `-thumb.jpg` (`avg 10,318 B`) | **-89.5% avg image bytes**, **0** `404` responses |
| `/` (Today) SSR TTFB / Auth+REST | `130.87 ms` cold / `47.21 ms` warm med · `1+10` SSR (`2+10` Kong) | `85.94 ms` cold / `33.2 ms` warm med · `1+9` cold / `1+5` warm (`2+5` Kong) | **-29.7% warm TTFB**, **-50% warm REST** |
| `/saints` SSR TTFB / Auth+REST | `51.23 ms` cold / `35.46 ms` warm med · `1+5` SSR (`2+5` Kong) | `49.84 ms` cold / `28.74 ms` warm med · `1+3` (`2+3` Kong) | **-19.0% warm TTFB**, **-40% REST** |
| `/prayers` SSR TTFB / Auth+REST | `47.46 ms` cold / `39.23 ms` warm med · `1+10` SSR (`2+10` Kong) | `34.21 ms` cold / `30.28 ms` warm med · `1+5` cold / `1+4` warm (`2+4` Kong) | **-22.8% warm TTFB**, **-60% warm REST** |
| `/saints/joseph` SSR TTFB / Auth+REST | `43.37 ms` cold / `37.74 ms` warm med · `1+9` SSR (`2+9` Kong) | `31.92 ms` cold / `27.84 ms` warm med · `1+8` cold / `1+5` warm (`2+5` Kong) | **-26.2% warm TTFB**, **-44.4% warm REST** |
| `/favourites` SSR TTFB / Auth+REST | `42.34 ms` cold / `35.01 ms` warm med · `1+7` SSR (`2+7` Kong) | `32.16 ms` cold / `25.59 ms` warm med · `1+3` (`2+3` Kong) | **-26.9% warm TTFB**, **-57.1% REST** |
| Fresh browser CWV (`LCP` / `CLS` / `404`) | LCP `104–180 ms`, CLS `0` | LCP `84–136 ms`, CLS `0`, `0` 404s | All targets (`<= 2500 ms` LCP, `<= 0.1` CLS) passed |
| List viewport prefetch RSCs (`/saints` / `/prayers`) | `11` / `12` RSC prefetch requests | `4` / `4` RSC prefetch requests (`TabBar` only) | **-63.6% / -66.7%** prefetch storms eliminated |
| Tab navs (`Today -> Saints -> Prayers -> Favourites`) | `167.19 ms` (8 RSC) / `100.72 ms` (8 RSC) / `105.7 ms` (2 RSC) | `86.96 ms` (1 RSC) / `72.22 ms` (1 RSC) / `74.2 ms` (1 RSC) | **-28% to -48% faster**, 1 RSC per switch |
| `/saints/joseph` Prayers -> Story switch | `194.31 ms` (`3` network calls) | `49.48 ms` (`0` network calls) | **-74.5% faster**, local tab switch |
| Favourite toggle (badge sync / RSC refresh) | `108.95 ms` badge / `1` duplicate RSC refresh | `24.93 ms` badge / `0` duplicate RSC refresh | **-77.1% faster**, no `router.refresh()` waterfall |
| `/saints` search `"joseph"` (max key / total) | `37.9 ms` / `238.9 ms` | `34.5 ms` / `225.02 ms` (`maxEventDurationMs: 16 ms`) | Responsive (`<= 200 ms` INP) |
| `GET /api/offline-pack` (1st / `If-None-Match` 2nd) | `200 (162,666 B)` / `200 (162,666 B)` (no `ETag`) | `200 (162,666 B)` with `ETag` / `304 Not Modified (0 B)` | **100% repeat payload savings (`304`)** |

- **Region-Alignment Status:** `vercel.json` now pins Vercel Functions to `regions: ["sin1"]` (Singapore), matching the linked live Supabase project (`ap-southeast-1`).

---

## 3. Where & What to Work On Next

### Pending User Vercel Preview Comparison & Merge Gate
1. **Verify Vercel Preview Deployment (`origin/perf/system-design`):**
   - Ensure Vercel **Preview** scope has the required Supabase + Turnstile environment variables enabled, and confirm the Preview hostname (or `*.vercel.app`) is allowed in **Cloudflare Turnstile -> Widget Hostnames**.
   - Compare the Vercel Preview deployment side-by-side against `main` over Wi-Fi / 4G.
2. **Optional Live Thumbnail Backfill:**
   - Existing live saints safely fall back to full-size portraits (`portrait_has_thumb = false`, zero 404s) until `npm run backfill:thumbnails` is run once from an untracked shell pointed at live Supabase (`NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`).
3. **Final Merge Upon Explicit User Approval:**
   - Once the user confirms Vercel Preview looks good and approves merging, mark the final Checkpoint 8 checkbox in `tasks/todo.md`, update `handoff.md`, merge `perf/system-design` into `main`, and push `main` only with explicit user approval.
