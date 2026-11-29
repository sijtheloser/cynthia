# SAINTLY — Session Handoff

## 1. Read First (Required Documentation Before Any Work)

Before making any edits, dispatching subagents, or running mutations, read these files in order:

1. `AGENTS.md` — mandatory coding conventions, verification commands (`npx supabase start`, `npm run seed`, `npm run test:e2e`), subagent concurrency rules (`Task 17` sequential after `Task 16`, `Task 18` sequential after `Task 17`), and review-gate commit + `handoff.md` protocol.
2. `tasks/plan.md` and `tasks/todo.md` — Milestone 5 **Task 16** completion and **Task 17 (`Playwright End-to-End Suite`)** acceptance criteria & dependencies.
3. `docs/spec/saintly-v1.md` — load **only** the sections required for Milestone 5 Task 17:
   - **Section 3 (`Information Architecture, Routes & Screen Map`)**: HTTP `200` Sign-In Gate + OG preview metadata (`/saints/francis`, `/prayers/angelus`), 6-digit Email OTP + Turnstile test key, 4-tab navigation, and `5+4` novena buttons + `Reset days` intention preservation.
   - **Section 7 (`PWA & Offline Architecture`)**: offline cached reading + Sign-Out purge (`saintly-pages-html`, `saintly-pages-rsc`, `IndexedDB`, `saintly:*` `localStorage`).
   - **Section 8 (`Testing Strategy` & `Code Style`)**: `e2e/` Playwright requirements (`playwright.config.ts`, `e2e/auth-and-og.spec.ts`, `e2e/reader-and-novena.spec.ts`, `e2e/offline-and-signout.spec.ts`, `e2e/admin-cms.spec.ts`).
4. Existing pattern files in `src/` and `tests/` to mirror:
   - `tests/integration/rls.test.ts` — local Supabase setup (`127.0.0.1:54321`), service-role helpers, and integration environment conventions.
   - `.env.example` and `supabase/config.toml` — local Turnstile test keys (`1x00000000000000000000AA`) and local Mailpit API (`http://127.0.0.1:54324`).
   - `src/components/reader/NovenaTracker.tsx`, `src/components/reader/OfflineSyncProvider.tsx`, and `src/components/admin/SaintForm.tsx` — interactive labels, test hooks, and mobile/desktop selectors.

---

## 2. Current Project & Review/Git State

- **Active Milestone:** Milestone 5 — *Offline PWA, End-to-End Verification & Launch Readiness* (`tasks/todo.md` Tasks 16–18; Task 16 committed, **Task 17** next).
- **Completed & Committed (`main`):**
  - **Milestone 1–4 (Tasks 1–15, Checkpoints 1–4):** Foundation, Marian tokens, schema/RLS/RPCs, Passwordless Auth & Sign-In Gate, seed assets/RLS suite, Account settings/purge, Reader offerings & WhatsApp OG/Quote Card (`cf56f53`, `d605033`), `/admin` overview + `sharp` portrait pipeline + `FocalPointPicker` (`e854983`, `062863c`), and Saint & Daily Prayer editors with live mobile previews (`e45c660`, `9c18585`).
  - **Milestone 5, Task 16 (Serwist PWA Manifest, Auth-Guarded HTML/RSC Caches & Authenticated `IndexedDB` Offline Sync/Queue):** Implemented, verified, reviewed, and committed (`385b8d2`).
- **Latest Committed `HEAD`:** `385b8d2` (`feat: add Serwist PWA manifest, auth-guarded caches, and offline IndexedDB sync queue`), followed by tracking commit marking Task 16 complete.
- **Review / Git State:** `Committed & clean — ready for next task` (`public/sw.js` generated on build is gitignored; `dummy.md` remains an untracked local user note, keep unstaged and untouched).

---

## 3. Where & What to Work On Next

### Next Unblocked Task (Milestone 5 — Task 17)
- **Task 17 — Playwright End-to-End Suite**
  - **Orchestration:** **1 sequential agent** (`AGENTS.md` Section 4: `16 -> 17 -> 18` sequential chain; `playwright.config.ts` and shared `e2e/` fixtures come before specs).
  - **Files to create:** `playwright.config.ts`, `scripts/e2e-webserver.mjs`, `e2e/helpers/e2e-fixtures.ts`, `e2e/auth-and-og.spec.ts`, `e2e/reader-and-novena.spec.ts`, `e2e/offline-and-signout.spec.ts`, `e2e/admin-cms.spec.ts` (keep strictly under `e2e/` — `vitest.config.ts` excludes `e2e/**`).
  - **Key acceptance criteria:**
    - Exercises unauthenticated `/saints/francis` & `/prayers/the-angelus` HTTP `200`, `< 200 KB` JPEG OG metadata (`/api/og/saint/francis`), and Sign-In Gate with zero story/prayer leak.
    - Tests 6-digit Email OTP login using Cloudflare Turnstile dummy test key and reading Mailpit REST API (`http://127.0.0.1:54324/api/v1/messages`).
    - Verifies 4-tab navigation + patronage/feast search, `5+4` novena `>= 44×44px` buttons + `Reset days` intention preservation, offline cached reading & queue + Sign Out cache/storage wipe (`saintly-pages-html`, `saintly-pages-rsc`, `IndexedDB`, `localStorage`), and desktop + mobile `/admin` workflows.

### Key Verification & Watchouts
- **Playwright local stack:** Task 17 execution requires Docker + `npx supabase start` + `npx supabase db push` + `npm run seed` + production/dev Next server + `npm run test:e2e`. Remember to run browser/local server tests outside the sandbox only when network/port binding is needed (`<terminal_sandbox>` Rules 1 & 8).
- **Concurrent Windows build note:** When `npm run dev` (`next dev --turbopack`) is running in another terminal on Windows, run `$env:NEXT_DIST_DIR = 'build'; npm run build` (then remove `build/` and keep `tsconfig.json` clean without `build/types/**/*.ts` while preserving `"webworker"` in `lib`), plus `npm run lint`, `npm run typecheck`, and `npm test`.
