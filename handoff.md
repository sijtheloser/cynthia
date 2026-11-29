# SAINTLY — Session Handoff

## 1. Read First (Required Documentation Before Any Work)

Before making any edits, dispatching subagents, or running mutations, read these files in order:

1. `AGENTS.md` — mandatory coding conventions, verification commands (`npm run lint`, `npm run typecheck`, `npm test`, `npm run test:rls`, `npm run test:e2e`, `npm run build`), security invariants, subagent concurrency (`Task 18` sequential after `Task 17`), and review-gate commit + `handoff.md` protocol.
2. `tasks/plan.md` and `tasks/todo.md` — Milestone 5 **Task 17** completion and **Task 18 (`WCAG AA Contrast & Ergonomics Audit, Production Build & Deployment/DNS Runbook`)** acceptance criteria & Checkpoint 5 requirements.
3. `docs/spec/saintly-v1.md` — load **only** the sections required for Milestone 5 Task 18:
   - **Section 2 (`Brand Identity & Design System`)**: Light & Midnight Navy Dark mode tokens, WCAG AA contrast (`>= 4.5:1` text, `>= 3:1` UI graphics), `--reader-scale`, and `>= 44×44px` tap targets.
   - **Section 4 (`Tech Stack & Hosting Profile`)**: Stage 2 Cloudflare `.com`/`.app` domain, Resend `mail.<domain>` SPF/DKIM/DMARC, Supabase Pro + Turnstile + Google OAuth, and Vercel production setup.
   - **Section 8 (`Security & Next.js Configuration Mandates` & `Boundaries`)**: CSP, `remotePatterns`, `INITIAL_ADMIN_EMAILS`, and zero leaked secrets.
   - **Section 9 (`Success Criteria & Pre-Build Decisions`)**: all 6 launch readiness criteria and aunt CMS onboarding flow.
4. Existing pattern files in `src/` and `supabase/` to reference:
   - `src/app/globals.css` and `src/lib/saints/tint.ts` — authoritative CSS variables and luminance math (`getRelativeLuminance`).
   - `src/components/reader/NovenaTracker.tsx`, `src/components/reader/TabBar.tsx`, and `e2e/reader-and-novena.spec.ts` — responsive tap-target (`320px`/`390px`) and scale rules.
   - `.env.example`, `next.config.ts`, `supabase/config.toml`, and `scripts/seed.ts` — exact environment variables, CSP domains, redirect callbacks, and admin onboarding flow for `docs/deployment-runbook.md`.

---

## 2. Current Project & Review/Git State

- **Active Milestone:** Milestone 5 — *Offline PWA, End-to-End Verification & Launch Readiness* (`tasks/todo.md` Tasks 16–18; **Task 17** committed cleanly, ready for **Task 18**).
- **Completed & Committed (`main`):**
  - **Milestone 1–4 (Tasks 1–15, Checkpoints 1–4):** Foundation, Marian tokens, schema/RLS/RPCs, Passwordless Auth & Sign-In Gate, seed assets/RLS suite, Account settings/purge, Reader offerings & WhatsApp OG/Quote Card (`cf56f53`, `d605033`), `/admin` overview + `sharp` portrait pipeline + `FocalPointPicker` (`e854983`, `062863c`), and Saint & Daily Prayer editors with live mobile previews (`e45c660`, `9c18585`).
  - **Milestone 5, Task 16:** Serwist PWA manifest, custom Marian icons, auth-guarded HTML/RSC caches, `/api/offline-pack`, `IndexedDB` sync/queue, and `/offline` fallback (`385b8d2`, `076f7b1`).
  - **Milestone 5, Task 17:** Playwright 9-test E2E suite (Auth Gate + OG, Mailpit 6-digit OTP, 4-tab reader/novena ergonomics, offline sync + sign-out cache purge, desktop/mobile `/admin` CMS) and SW sign-out cache purge race hardening (`5214173`).
- **Latest Committed `HEAD`:** `5214173` (`test: add Playwright E2E suite and harden SW sign-out cache purge`, followed by this tracking commit).
- **Review / Git State:** `Committed & clean — ready for next task` (`public/sw.js` generated on build is gitignored; `dummy.md` remains an untracked local user note, keep unstaged and untouched).

---

## 3. Where & What to Work On Next

### Next Unblocked Task (Milestone 5 — Task 18)
- **Task 18 — WCAG AA Contrast & Ergonomics Audit, Production Build & Deployment/DNS Runbook**
  - **Orchestration:** **1 dedicated `self` agent** (`AGENTS.md` Section 4: sequential final task closing Checkpoint 5).
  - **Likely files to create/inspect:**
    - `tests/unit/contrast.test.ts` (automated WCAG 2.1 contrast ratio verification across all Light Mode and Midnight Navy Dark Mode tokens in `src/app/globals.css`, proving `>= 4.5:1` text and `>= 3:1` UI graphics + `--gold-ink` `#8a6314` / `--gold-ui` `#9e7118` light-surface compliance, plus ergonomics assertions for `--reader-scale` on `.prayer-text` & `.prose` and `>= 44×44px` tap targets).
    - `docs/deployment-runbook.md` (comprehensive Stage 2 runbook: Cloudflare `.com`/`.app` DNS & Turnstile production keys, Resend `mail.<domain>` SPF/DKIM/DMARC + Supabase custom SMTP & OTP template verification, Supabase Pro + Storage bucket + Google OAuth callback URLs, Vercel environment variables including `INITIAL_ADMIN_EMAILS`, initial database push/seed + aunt curator onboarding guide, and post-deploy smoke checks).
    - Final full verification across the entire project: `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:rls`, `npm run test:e2e`, and isolated `NEXT_DIST_DIR=build npm run build`.

### Key Verification & Watchouts
- **Playwright local stack:** Running `npm run test:e2e` requires local Supabase (`127.0.0.1:54321`) and Mailpit (`127.0.0.1:54324`), plus `BypassSandbox: true` on Windows due to local port binding, browser execution, and `.next-e2e/` creation.
- **Concurrent Windows build note:** When `npm run dev` (`next dev --turbopack`) is running in another terminal on Windows, run `$env:NEXT_DIST_DIR = 'build'; npm run build` (then remove `build/` and keep `tsconfig.json` clean without `build/types/**/*.ts` while preserving `"webworker"` in `lib`).
