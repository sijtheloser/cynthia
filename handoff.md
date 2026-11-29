# SAINTLY — Session Handoff

## 1. Read First (Required Documentation Before Any Work)

Before making any edits, dispatching subagents, or running mutations, read these files in order:

1. `AGENTS.md` — mandatory coding conventions, RSC vs. client boundaries, 5-step Server Action pattern, subagent concurrency & disjoint file ownership rules, verification commands, Ask First boundary on new npm dependencies, and review-gate commit + `handoff.md` protocol.
2. `tasks/plan.md` and `tasks/todo.md` — Milestone 4 (**Tasks 13–15**) completion and Milestone 5 (**Tasks 16–18**) sequence (`16 -> 17 -> 18`).
3. `docs/spec/saintly-v1.md` — load **only** the sections required for Milestone 5 Task 16:
   - **Section 3 (`Universal Sign-In Gate + Public WhatsApp Link Previews`)**: HTTP `200` `X-Saintly-Auth: gate` (`Cache-Control: private, no-store`) vs `X-Saintly-Auth: authenticated` header rules.
   - **Section 7 (`PWA & Offline Architecture`)**: `src/app/manifest.ts`, custom Royal Blue & Heavenly Gold icons (`192`, `512`, `maskable`, Apple touch icon), Serwist `src/app/sw.ts` (`NetworkOnly` on `/admin/**`, `/account`, `/login`, `/auth/**`; separate `saintly-pages-html` vs `saintly-pages-rsc` caches; `X-Saintly-Auth: authenticated` guard), `/api/offline-pack`, `IndexedDB` snapshot + toggle queue, and mandatory `SIGNED_OUT` / user-switch cache purge.
   - **Section 8 (`Security & Next.js Configuration Mandates`)**: `next.config.ts` CSP & Serwist integration, `getUser()` enforcement, and unit tests in `tests/unit/`.
4. Existing pattern files in `src/` to mirror:
   - `src/lib/offline/purge.ts` — existing `DYNAMIC_CACHE_PREFIXES` (`saintly-pages-html`, `saintly-pages-rsc`), `OFFLINE_IDB_NAME` (`saintly-offline`), and `purgeClientSessionData()`.
   - `src/components/reader/AccountSettings.tsx` — existing sign-out client cleanup hook.
   - `src/middleware.ts` and `next.config.ts` — `X-Saintly-Auth` response headers, `matcher`, and `NEXT_DIST_DIR` build isolation + CSP config.

---

## 2. Current Project & Review/Git State

- **Active Milestone:** Milestone 4 complete (reviewed & committed) — ready to begin **Milestone 5: Offline PWA, End-to-End Verification & Launch Readiness** (`tasks/todo.md` Task 16 next).
- **Completed & Committed (`main`):**
  - **Milestone 1 (Tasks 1–3, Checkpoint 1):** Foundation, design tokens, domain helpers, PostgreSQL schema/RLS migration & TypeScript types.
  - **Milestone 2 (Tasks 4–7, Checkpoint 2):** Auth guards, 6-digit Email OTP + Turnstile + Google login + Sign-In Gate, bundled seed assets/script + RLS integration tests, `/account` preferences & Sign-Out purge (`44c2cf4`).
  - **Milestone 3 (Tasks 8–12, Checkpoint 3):** Cozy `480px` Reader Shell, Today (`/`), Saints Library & Detail (`/saints/**`), Unified Prayers Hub & Distraction-Free Reader (`/prayers/**`, `/saints/[slug]/prayers/[prayerSlug]`), 9-Day Novena `5+4` Tracker (`/saints/[slug]/novena`), Synced Favourites (`/favourites`), and Node + `sharp` `< 200 KB` JPEG WhatsApp OG / `1080×1350` Quote Card (`/api/og/saint/[slug]`) (`ff16a7a`, `cf56f53`, `d605033`).
  - **Session Continuity Docs & Skill:** `AGENTS.md` handoff protocol + read-only `/handoff` skill (`8035b07`).
  - **Milestone 4, Task 13:** `/admin` shell, overview dashboard, `sharp` portrait normalization + `FocalPointPicker` (`e854983`, `062863c`).
  - **Milestone 4, Tasks 14 & 15:** Responsive Saint editor (`/admin/saints/**`), Daily Prayers & Devotions editor (`/admin/prayers/**`), discriminated Draft/Publish Zod schemas, atomic `admin_save_saint` saves, locked published slugs, orphan portrait cleanup, category reordering, and `390px` live mobile previews (`e45c660`). *(Note: automated lint/typecheck/unit/build checks passed; live browser check of Checkpoint 4 remains unchecked until manual browser testing or Task 17 E2E).*
- **Latest Committed `HEAD`:** `e45c660` (`feat: add responsive saint and daily prayer admin editors with live mobile previews`), followed by tracking commit completing Milestone 4 Checkpoint 4.
- **Review / Git State:** `Committed & clean — ready for next task` (`dummy.md` remains an untracked local user reference note; keep unstaged and untouched).

---

## 3. Where & What to Work On Next

### Next Unblocked Task (Milestone 5 — Task 16)
- **Task 16 — Serwist PWA Manifest, Auth-Guarded HTML/RSC Caches & Authenticated `IndexedDB` Offline Sync/Queue**
  - **Orchestration:** **1 sequential agent** (`AGENTS.md` Section 4: Milestone 5 follows sequential dependency chain `16 -> 17 -> 18`).
  - **Ask First Requirement:** `@serwist/next` and `serwist` are not yet in `package.json`; confirm with the user before running `npm install` (`AGENTS.md` Section 6: Ask First before adding npm dependencies).
  - **Likely files to create/modify:**
    - `package.json` / lockfile *(after user approval to install `@serwist/next` and `serwist`)*
    - `next.config.ts` (wrap config with `withSerwist` cleanly while preserving `NEXT_DIST_DIR` and CSP headers)
    - `src/app/manifest.ts` + custom Royal Blue & Heavenly Gold PWA icons (`192`, `512`, `maskable`, Apple icon)
    - `src/app/sw.ts` (`NetworkOnly` on `/admin/**`, `/account`, `/login`, `/auth/**`; separate `saintly-pages-html` vs `saintly-pages-rsc` caches; `X-Saintly-Auth: authenticated` `cacheWillUpdate` guard; `CacheFirst` for `saint-portraits`)
    - `src/app/api/offline-pack/route.ts` (`requireUser` / `getUser()` returning compact published snapshot + user favourites/novena progress, `401` if unauthenticated)
    - `src/lib/offline/idb.ts` + `src/components/reader/OfflineSyncProvider.tsx` (mount inside `(reader)/layout.tsx`; listen to `onAuthStateChange` `SIGNED_OUT` / user switch to run `purgeClientSessionData()`, cache snapshot, queue & replay offline favourite/novena toggles)
    - `tests/unit/offline-pwa.test.ts`

### Key Verification & Watchouts
- **Concurrent Windows build note:** When `npm run dev` (`next dev --turbopack`) is running in another terminal on Windows, run `$env:NEXT_DIST_DIR = 'build'; npm run build` (then remove `build/` and keep `tsconfig.json` clean without `build/types/**/*.ts`), plus `npm run lint`, `npm run typecheck`, and `npm test`.
- **Keep `prototype/` and `dummy.md` untouched** and never cache `X-Saintly-Auth: gate` responses in Serwist.
