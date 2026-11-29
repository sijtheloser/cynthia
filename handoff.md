# SAINTLY — Session Handoff

## 1. Read First (Required Documentation Before Any Work)

Before making any edits, starting follow-up enhancements, or running production launch commands, read these files in order:

1. `AGENTS.md` — mandatory coding conventions, verification commands (`npm run lint`, `npm run typecheck`, `npm test`, `npm run test:rls`, `npm run test:e2e`, `npm run build`), security invariants, subagent concurrency, and review-gate commit + `handoff.md` protocol.
2. `tasks/plan.md` and `tasks/todo.md` — completed Milestones 1–5 (all 18 Tasks & Checkpoints 1–5).
3. `docs/spec/saintly-v1.md` (Sections 2, 4, 8, and 9) and `docs/deployment-runbook.md` — WCAG AA Marian palette tokens, Stage 2 custom domain/DNS/Resend/Supabase Pro/Vercel setup, aunt curator onboarding, and post-deploy smoke checklist.
4. Key recent pattern files in `src/` and `tests/`:
   - `src/app/globals.css` and `src/app/(reader)/layout.tsx` — WCAG 1.4.11 `:focus-visible` (`--gold-ui`) and synchronous pre-paint theme/scale hydration script.
   - `tests/unit/contrast.test.ts` — automated WCAG 2.1 contrast ratio, light-surface `#d6a644` regression guard, `--reader-scale`, and tap-target audit.

---

## 2. Current Project & Review/Git State

- **Active Milestone:** Milestone 5 — *Offline PWA, End-to-End Verification & Launch Readiness* (**All 18 Tasks & Checkpoints 1–5 complete and committed cleanly on `main`**).
- **Completed & Committed (`main`):**
  - **Milestone 1–4 (Tasks 1–15, Checkpoints 1–4):** Foundation, Marian tokens, schema/RLS/RPCs, Passwordless Auth & Sign-In Gate, seed assets/RLS suite, Account settings/purge, Reader offerings & WhatsApp OG/Quote Card (`cf56f53`, `d605033`), `/admin` overview + `sharp` portrait pipeline + `FocalPointPicker` (`e854983`, `062863c`), and Saint & Daily Prayer editors with live mobile previews (`e45c660`, `9c18585`).
  - **Milestone 5, Task 16:** Serwist PWA manifest, custom Marian icons, auth-guarded HTML/RSC caches, `/api/offline-pack`, `IndexedDB` sync/queue, and `/offline` fallback (`385b8d2`, `076f7b1`).
  - **Milestone 5, Task 17:** Playwright 9-test E2E suite (Auth Gate + OG, Mailpit 6-digit OTP, 4-tab reader/novena ergonomics, offline sync + sign-out cache purge, desktop/mobile `/admin` CMS) and SW sign-out cache purge race hardening (`5214173`, `91b7381`).
  - **Milestone 5, Task 18 & Checkpoint 5:** WCAG 1.4.11 `--gold-ui` focus/alert fixes, synchronous pre-paint theme/scale hydration in `ReaderLayout`, automated `tests/unit/contrast.test.ts` (`7/7`), live Chromium contrast/ergonomics audit (`5/5`), production build verification, and `docs/deployment-runbook.md` (`020c9e5`).
- **Latest Committed `HEAD`:** `020c9e5` (`feat: complete WCAG AA contrast audit and add Stage 2 deployment runbook`, followed by this tracking commit).
- **Review / Git State:** `Committed & clean — SAINTLY v1 ready for Stage 2 launch` (`public/sw.js` generated on build is gitignored; `dummy.md` remains an untracked local user note, keep unstaged and untouched).

---

## 3. Where & What to Work On Next

### Stage 2 Launch or Follow-Up Work
- **Completed Roadmap:** All 18 implementation tasks and Checkpoints 1–5 in `tasks/plan.md` and `tasks/todo.md` are complete and verified.
- **Stage 2 Production Launch:** When ready to launch externally, follow `docs/deployment-runbook.md` step-by-step (Cloudflare domain/DNS/Turnstile, Resend `mail.<domain>` SPF/DKIM/DMARC, Supabase Pro schema push & Auth SMTP/OTP/Google OAuth, Vercel env vars including `INITIAL_ADMIN_EMAILS`, one-time `npm run seed`, aunt curator onboarding, and post-deploy smoke checks).
- **Follow-Up Work / Pre-Launch Polish:** Ready for any additional user-requested follow-up tasks on a clean `main` branch.
- **Verification Snapshot (All Green at `020c9e5`):**
  - `npm run lint` — PASS (`eslint .`)
  - `npm run typecheck` — PASS (`tsc --noEmit --incremental false`)
  - `npm test` — PASS (`17/17` files, `113/113` tests including `tests/unit/contrast.test.ts` `7/7`)
  - `npm run test:rls` — PASS (`6/6` local Postgres RLS & trigger tests)
  - `npm run test:e2e` — PASS (`9/9` Playwright E2E tests in `15.0s`)
  - `NEXT_DIST_DIR=build npm run build` — PASS (all App Router routes + Serwist `/sw.js`, `build/` removed and `tsconfig.json` kept clean)
