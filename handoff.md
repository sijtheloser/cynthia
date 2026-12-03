# SAINTLY — Session Handoff

## 1. Read First (Required Documentation Before Any Work)

Before making any edits, spawning `/swarm` workers, or creating commits, read these files in order:

1. `AGENTS.md` — mandatory coding conventions, verification commands (`npm run lint`, `npm run typecheck`, `npm test`, `npm run test:rls`, `npm run test:e2e`, `npm run build`), security invariants, `/swarm` orchestration rules, and review-gate commit + `handoff.md` protocol.
2. `tasks/plan.md` and `tasks/todo.md` — Milestone 6 **Tasks 19–21** completion, dependency order (`Task 22` -> `Task 23`), and **Task 22 (`Existence-Aware Email + Password Login (/login) & 6-Digit Forgot Password (/forgot-password)`)** acceptance criteria.
3. `docs/intent/saintly.md` and `docs/spec/saintly-v1.md` — load the Milestone 6 sections needed for Task 22:
   - **Section 2 (`Brand Identity & Design System` & `Responsive Shell Split`)**: Light/Dark WCAG AA tokens (`--gold-ink` `#8a6314`, `--gold-ui` `#9e7118`, `--ok` `#146c36`/`#4ade80`, zero `#d6a644` on light surfaces), `>= 44×44px` tap targets, and `480px` auth shell.
   - **Section 3 (`Detail, Reader, Auth & Sharing Routes` -> `/login`, `/forgot-password`, `/auth/callback`)**: Existence-aware Email + Password login (no Google OAuth, no passwordless login), 3-step in-screen `/forgot-password` recovery reusing `PasswordChecklist`, and `/auth/callback` routing `!password_configured` users to `/register`.
4. Existing pattern files in `src/` to mirror:
   - `src/app/(auth)/register/actions.ts` (single-use Turnstile rule: server `verifyTurnstileToken` when NOT calling GoTrue vs. passing `captchaToken` once to GoTrue `signInWithPassword` / `signInWithOtp`).
   - `src/components/auth/PasswordChecklist.tsx` (reused directly in `/forgot-password` Step 3) and `src/components/auth/RegisterForm.tsx` (Turnstile mount/reset + 3-step UI conventions).
   - `src/app/auth/callback/route.ts` and `src/components/auth/LoginForm.tsx` (files being updated in Task 22).

---

## 2. Current Project & Review/Git State

- **Active Milestone:** Milestone 6 — *Overview Landing Page, Verified Email + Password Auth & Name Personalization* (`tasks/todo.md` Tasks 19–23).
- **Completed & Committed (`main`):**
  - **Milestones 1–5 (Tasks 1–18, Checkpoints 1–5):** Complete v1 devotional reader, `/admin` CMS, WhatsApp OG/Quote Cards, Serwist offline PWA + sign-out cache purge, 9-test Playwright E2E suite (`5214173`, `91b7381`), WCAG AA contrast audit + pre-paint theme/scale hydration + Stage 2 runbook (`020c9e5`, `d9369a4`).
  - **Milestone 6 Spec, Runbook & Plan:** `docs/intent/saintly.md`, `docs/spec/saintly-v1.md`, `docs/deployment-runbook.md` (`a68e3f9`), and `tasks/plan.md` / `tasks/todo.md` (`e9ae9f9`).
  - **Milestone 6, Task 19 & `/swarm` Rule:** Schema migration `20261130000001_auth_names_and_password_state.sql`, `database.types.ts`, `password-schemas.ts`, `server-auth.ts`, `safe-next-path.ts`, seed & RLS updates (`9bedaa2`), plus `AGENTS.md` `/swarm` rules & Task 19 tracking (`8b81373`).
  - **Milestone 6, Task 20:** Responsive `960px` `LandingPage` on signed-out `/`, pure RSC `SignInGate` shared-link preview gate, `/register` & `/forgot-password` SW `NetworkOnly` rules, and unit/RSC tests (`4c55a9c`, tracking `c5599a7`).
  - **Milestone 6, Task 21:** WCAG AA `--ok` token, reusable `PasswordChecklist`, 3-step guided `/register` Server Actions + `RegisterForm` + `/register/page.tsx`, and 13 unit/integration tests (`4e76aca`).
- **Latest Feature Commit:** `4e76aca` (`feat: add 3-step guided registration with email OTP verification and PasswordChecklist`, followed by this tracking commit and push to `origin/main`).
- **Review / Git State:** `Committed & clean — ready for Task 22` (`public/sw.js` is gitignored; `dummy.md` remains an untracked local user note — keep unstaged and untouched).

---

## 3. Where & What to Work On Next

### Next Unblocked Task
- **Task 22: `Existence-Aware Email + Password Login (/login) & 6-Digit Forgot Password (/forgot-password)`**
  - **Dependencies:** Tasks 19, 21 (satisfied).
  - **Blocked downstream until Task 22 finishes:** Task 23 (personalized greeting, initials badge, `/account` name & Change Password, full Playwright E2E suite).

### Orchestration & Disjoint File Ownership Plan
- **Single sequential worker** (or 2 parallel `/swarm` workers ONLY if `/login` and `/forgot-password` keep disjoint test files; **1 dedicated sequential worker** is cleanest since `auth-and-login.test.tsx` covers both): assign 1 `/swarm` worker if the user invokes `/swarm`, or 1 dedicated `self` subagent outside `/swarm`.
- **Owned files for Task 22:**
  - `src/app/(auth)/login/actions.ts` (CREATE — `loginWithPasswordAction`: checks Turnstile once per branch, `lookupProfileByEmail` -> `ACCOUNT_NOT_FOUND` / `REGISTRATION_INCOMPLETE` routing to `/register?email=...&next=...`, else `signInWithPassword` + `promoteVerifiedInitialAdmin` + `revalidatePath`)
  - `src/components/auth/LoginForm.tsx` (REWORK — Email + Password with Show/Hide toggle, Turnstile, `"Forgot password?"` link, warm callouts routing unregistered/unfinished emails to `/register?email=...&next=...`; remove Google OAuth & passwordless OTP completely)
  - `src/app/(auth)/login/page.tsx` (UPDATE — support `?email=` and `?next=` prefill, updated Email + Password copy, and `<Link href="/">` crest header)
  - `src/app/(auth)/forgot-password/actions.ts` (CREATE — 3-step recovery actions: request 6-digit reset code with `shouldCreateUser: false` + single-use Turnstile + existence hint, `verifyOtp`, and `completePasswordResetAction` setting new password via `service_role` + `password_configured = true`)
  - `src/components/auth/ForgotPasswordForm.tsx` (CREATE — 3-step in-screen recovery UI reusing `PasswordChecklist`)
  - `src/app/(auth)/forgot-password/page.tsx` (CREATE — 480px auth shell page supporting `?email=` & `?next=`)
  - `src/app/auth/callback/route.ts` (UPDATE — route verified users with `!password_configured` to `/register?next=...`)
  - `tests/unit/auth-and-login.test.tsx` (UPDATE — replace legacy OTP/Google tests with existence-aware `/login`, `/forgot-password`, and `/auth/callback` tests)
- **Coordinator-owned tracking files:** `tasks/plan.md`, `tasks/todo.md`, `handoff.md`.

### Key Acceptance Criteria, Verification & Watchouts
- **Single-use Turnstile rule (CRITICAL):** Never call `verifyTurnstileToken` AND pass the same `captchaToken` to Supabase GoTrue (`signInWithPassword` / `signInWithOtp`). Verify via `verifyTurnstileToken` ONLY on branches that return early (`ACCOUNT_NOT_FOUND`, `REGISTRATION_INCOMPLETE`) without calling GoTrue; otherwise let GoTrue verify `captchaToken` once and map captcha errors identically.
- **Client/Server boundary (`AGENTS.md` Section 3):** Client components (`LoginForm.tsx`, `ForgotPasswordForm.tsx`) must NEVER import `@/lib/auth/server-auth` or `@/lib/supabase/admin`.
- **Contrast guardrail (`tests/unit/contrast.test.ts`):** Zero hardcoded `#d6a644`; use `borderColor: 'var(--gold-ui)'` on `--gold-soft` banners; all interactive buttons/links/toggles `>= 44×44px`.
- **Verification commands:** `npm run lint`, `npm run typecheck`, `npm test`, and isolated production build (`$env:NEXT_DIST_DIR = 'build'; npm run build` with `BypassSandbox: true`, then remove `build/` and confirm `git diff tsconfig.json` is empty).
- **E2E deferral:** Do not edit `e2e/` in Task 22; Playwright E2E updates run in Task 23.
