# SAINTLY — Session Handoff

## 1. Read First (Required Documentation Before Any Work)

Before making any edits, spawning `/swarm` workers, or creating commits, read these files in order:

1. `AGENTS.md` — mandatory coding conventions, verification commands (`npm run lint`, `npm run typecheck`, `npm test`, `npm run test:rls`, `npm run test:e2e`, `npm run build`), security invariants, `/swarm` orchestration rules, and review-gate commit + `handoff.md` protocol.
2. `tasks/plan.md` and `tasks/todo.md` — Milestone 6 **Task 19** & **Task 20** completion, dependency order (`Task 21` -> `Task 22` -> `Task 23`), and **Task 21 (`3-Step Guided Registration (/register) with Email OTP Verification & Live PasswordChecklist`)** acceptance criteria.
3. `docs/intent/saintly.md` and `docs/spec/saintly-v1.md` — load the Milestone 6 sections needed for Task 21:
   - **Section 2 (`Brand Identity & Design System` & `Responsive Shell Split`)**: Light/Dark WCAG AA tokens (`--gold-ink` `#8a6314`, `--gold-ui` `#9e7118`, zero `#d6a644` on light surfaces), `>= 44×44px` tap targets, and `480px` auth shell.
   - **Section 3 (`Detail, Reader, Auth & Sharing Routes` -> `/register`)**: 3-step guided registration (First/Last Name & Email + Turnstile -> 6-digit in-screen email OTP verification -> live 4-rule Password + Confirm Password setup), `INITIAL_ADMIN_EMAILS` promotion, and `safeNextPath` redirect.
   - **Section 5 (`Database Schema, Storage & RLS Policies` -> `profiles` & `guard_profile_update`)**: `first_name`, `last_name`, `display_name`, `password_configured` (`service_role` update only).
4. Existing pattern files in `src/` to mirror:
   - `src/lib/auth/password-schemas.ts` (client-safe 4-rule `evaluatePasswordChecklist`, Zod schemas, `getUserInitials`).
   - `src/lib/auth/server-auth.ts` (server-only `verifyTurnstileToken` and `lookupProfileByEmail`).
   - `src/components/auth/LoginForm.tsx` (Turnstile mount/reset pattern) and `src/lib/auth/guards.ts` (`promoteVerifiedInitialAdmin`).

---

## 2. Current Project & Review/Git State

- **Active Milestone:** Milestone 6 — *Overview Landing Page, Verified Email + Password Auth & Name Personalization* (`tasks/todo.md` Tasks 19–23).
- **Completed & Committed (`main`):**
  - **Milestones 1–5 (Tasks 1–18, Checkpoints 1–5):** Complete v1 devotional reader, `/admin` CMS, WhatsApp OG/Quote Cards, Serwist offline PWA + sign-out cache purge, 9-test Playwright E2E suite (`5214173`, `91b7381`), WCAG AA contrast audit + pre-paint theme/scale hydration + Stage 2 runbook (`020c9e5`, `d9369a4`).
  - **Milestone 6 Spec, Runbook & Plan:** `docs/intent/saintly.md`, `docs/spec/saintly-v1.md`, `docs/deployment-runbook.md` (`a68e3f9`), and `tasks/plan.md` / `tasks/todo.md` (`e9ae9f9`).
  - **Milestone 6, Task 19 & `/swarm` Rule:** Schema migration `20261130000001_auth_names_and_password_state.sql`, `database.types.ts`, `password-schemas.ts`, `server-auth.ts`, `safe-next-path.ts`, seed & RLS updates (`9bedaa2`), plus `AGENTS.md` `/swarm` rules & Task 19 tracking (`8b81373`).
  - **Milestone 6, Task 20:** Responsive `960px` `LandingPage` on signed-out `/`, pure RSC `SignInGate` shared-link preview gate, `/register` & `/forgot-password` SW `NetworkOnly` rules, and unit/RSC tests (`4c55a9c`).
- **Latest Feature Commit:** `4c55a9c` (`feat: add responsive overview landing page and refactor shared-link preview gate`, followed by this tracking commit).
- **Review / Git State:** `Committed & clean — ready for Task 21` (`public/sw.js` is gitignored; `dummy.md` remains an untracked local user note — keep unstaged and untouched).

---

## 3. Where & What to Work On Next

### Next Unblocked Task
- **Task 21: `3-Step Guided Registration (/register) with Email OTP Verification & Live PasswordChecklist`**
  - **Dependencies:** Task 19 (satisfied).
  - **Blocked downstream until Task 21 finishes:** Task 22 (reuses `PasswordChecklist` on `/forgot-password` & existence-aware `/login`) and Task 23 (greeting, initials badge, `/account` name & Change Password, full Playwright E2E suite).

### Orchestration & Disjoint File Ownership Plan
- **Single sequential worker** (Steps 1–3 of `/register` share `PasswordChecklist`, `register/actions.ts`, and `RegisterForm.tsx` state): assign 1 `/swarm` worker if the user invokes `/swarm`, or 1 dedicated `self` subagent via `invoke_subagent` outside `/swarm`.
- **Owned files for Task 21:**
  - `src/app/globals.css` & `tests/unit/contrast.test.ts` (accessible `--ok` green-check token across Light & Midnight Navy Dark Mode)
  - `src/components/auth/PasswordChecklist.tsx` (reusable live 4-rule checklist + Confirm Password match + Show/Hide toggle)
  - `src/app/(auth)/register/actions.ts` (Step 1 existence-aware Turnstile + `signInWithOtp`; Step 2 `verifyOtp`; Step 3 `completeRegistrationAction` setting password via `service_role`, updating `first_name`, `last_name`, `display_name`, `password_configured = true`, and running `promoteVerifiedInitialAdmin`)
  - `src/components/auth/RegisterForm.tsx` (3-step client UI: Name/Email + Turnstile -> in-screen 6-digit OTP verify with 30s resend cooldown -> Password setup)
  - `src/app/(auth)/register/page.tsx` (480px auth shell page supporting `?email=` and `?next=` prefill and resuming Step 3 if user is already verified with `!password_configured`)
  - `tests/unit/register-flow.test.tsx` (unit/component tests for `PasswordChecklist`, Step 1–3 transitions, existing-account `/login?email=...` hint, Turnstile rejection, and `completeRegistrationAction`)
- **Coordinator-owned tracking files:** `tasks/plan.md`, `tasks/todo.md`, `handoff.md`.

### Key Acceptance Criteria, Verification & Watchouts
- **Client/Server boundary (`AGENTS.md` Section 3):** `PasswordChecklist.tsx` and `RegisterForm.tsx` (`'use client'`) must import ONLY from `@/lib/auth/password-schemas` — never `@/lib/auth/server-auth` or `@/lib/supabase/admin`.
- **Single-use Turnstile rule:** Verify Turnstile on the server (`verifyTurnstileToken`) ONLY in the `ACCOUNT_EXISTS` branch; otherwise pass `captchaToken` once to Supabase GoTrue `signInWithOtp`.
- **Contrast guardrail (`tests/unit/contrast.test.ts`):** Zero hardcoded `#d6a644` in `src/app/**` or `src/components/**`; use `borderColor: 'var(--gold-ui)'` (never `var(--gold)`) on `--gold-soft` banners; keep all interactive controls `>= 44×44px`.
- **Verification commands:** `npm run lint`, `npm run typecheck`, `npm test`, and isolated production build (`$env:NEXT_DIST_DIR = 'build'; npm run build` with `BypassSandbox: true`, then remove `build/` and confirm `git diff tsconfig.json` is empty).
- **E2E deferral:** Do not edit `e2e/` in Task 21; Playwright E2E updates for the entire Milestone 6 auth flow are scheduled for Task 23 once Tasks 20–22 are all in place.
