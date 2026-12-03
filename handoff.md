# SAINTLY — Session Handoff

## 1. Read First (Required Documentation Before Any Work)

Before making any edits, dispatching subagents, or running migrations, read these files in order:

1. `AGENTS.md` — mandatory coding conventions, verification commands (`npm run lint`, `npm run typecheck`, `npm test`, `npm run test:rls`, `npm run test:e2e`, `npm run build`), security invariants, subagent concurrency (`Task 19` sequential -> `Task 20 ║ Task 21` parallel -> `Task 22` -> `Task 23`), and review-gate commit + `handoff.md` protocol.
2. `tasks/plan.md` and `tasks/todo.md` — **Milestone 6 (`Overview Landing Page, Verified Email + Password Auth & Name Personalization`, Tasks 19–23 & Checkpoint 6)** dependency graph and acceptance criteria.
3. `docs/intent/saintly.md` and `docs/spec/saintly-v1.md` — load the Milestone 6 sections:
   - **Section 2 (`Responsive Shell Split`)**: `960px` signed-out `/` Landing Page vs `480px` reader/auth vs `1120px` `/admin`.
   - **Section 3 (`Information Architecture, Routes & Screen Map`)**: Landing Page `/`, Preview `SignInGate`, 3-step `/register`, existence-aware `/login`, 3-step `/forgot-password`, personalized greeting + Account initials badge, and `/account` Name & Change Password.
   - **Section 5 (`Database Schema & RLS`)**: additive `20261130000001_auth_names_and_password_state.sql` (`first_name`, `last_name`, `password_configured`, `profiles_email_lower_idx`, and hardened `guard_profile_update()`).
4. Existing pattern files in `src/` and `supabase/` to mirror:
   - `supabase/migrations/20261127000001_fix_guard_profile_update.sql` — `SECURITY INVOKER` `guard_profile_update()` pattern.
   - `src/lib/auth/guards.ts` and `src/lib/auth/safe-next-path.ts` — server auth guards, `promoteVerifiedInitialAdmin`, and redirect validation.
   - `scripts/seed.ts` and `tests/integration/rls.test.ts` — local demo user seeding and Postgres RLS integration assertions.

---

## 2. Current Project & Review/Git State

- **Active Milestone:** Milestone 6 — *Overview Landing Page, Verified Email + Password Auth & Name Personalization* (`tasks/todo.md` Tasks 19–23; **Spec, Runbook, Plan & Task Breakdown committed cleanly — ready for Task 19**).
- **Completed & Committed (`main`):**
  - **Milestones 1–5 (Tasks 1–18, Checkpoints 1–5):** Complete v1 devotional reader, `/admin` CMS, WhatsApp OG/Quote Cards, Serwist offline PWA + sign-out cache purge, 9-test Playwright E2E suite (`5214173`, `91b7381`), WCAG AA contrast audit + pre-paint theme/scale hydration + Stage 2 runbook (`020c9e5`, `d9369a4`).
  - **Milestone 6 Spec, Runbook & Plan:** Updated `docs/intent/saintly.md`, `docs/spec/saintly-v1.md`, `docs/deployment-runbook.md` (`a68e3f9`), and `tasks/plan.md` / `tasks/todo.md` (this commit).
- **Latest Committed `HEAD`:** `a68e3f9` (`docs: specify landing page, verified password auth, and name personalization`, followed by this tracking commit).
- **Review / Git State:** `Committed & clean — ready for Task 19` (`dummy.md` remains an untracked local user note, keep unstaged and untouched).

---

## 3. Where & What to Work On Next

### Next Unblocked Task (Milestone 6 — Task 19)
- **Task 19 — Profile Name/Password Schema Migration, Auth Validation/Turnstile Helpers, Seed & RLS Tests**
  - **Orchestration:** **1 dedicated `self` agent** (`AGENTS.md` Section 4: sequential database & shared-contract foundation; once Task 19 is committed, **Task 20** and **Task 21** touch strictly disjoint files and can run **in parallel** with 2 `self` agents).
  - **Files owned by Task 19:**
    - `supabase/migrations/20261130000001_auth_names_and_password_state.sql`
    - `src/lib/supabase/database.types.ts`
    - `src/lib/auth/password-schemas.ts`
    - `src/lib/auth/safe-next-path.ts`
    - `scripts/seed.ts`
    - `tests/integration/rls.test.ts` (+ unit tests in `tests/unit/domain-helpers.test.ts` & `tests/unit/password-schemas.test.ts`)

### Key Verification & Watchouts
- **Schema & RLS guard:** `guard_profile_update()` must stay `SECURITY INVOKER` and block non-trusted updates to `role`, `email`, and `password_configured` while permitting users to edit `first_name`, `last_name`, `display_name`, `reader_step`, and `theme_pref`.
- **Turnstile server `siteverify`:** Never expose `TURNSTILE_SECRET_KEY` to the browser; handle Cloudflare's local test secret (`1x0000000000000000000000000000000AA`) cleanly so local dev & E2E pass offline/without live Turnstile keys.
- **Local Supabase on Windows:** Docker Desktop must be running (`docker desktop start` inside an `IsDaemon: true` task if stopped) before running `npx supabase start`, `npx supabase migration up`, `npm run seed`, `npm run test:rls`, or `npm run test:e2e` with `BypassSandbox: true`.
