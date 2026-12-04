# SAINTLY — Session Handoff

## 1. Read First (Required Documentation Before Any Work)

Before making any edits, spawning `/swarm` workers, or creating commits, read these files in order:

1. `AGENTS.md` — mandatory coding conventions, verification commands (`npm run lint`, `npm run typecheck`, `npm test`, `npm run test:rls`, `npm run test:e2e`, `npm run build`), security invariants, `/swarm` orchestration rules, and review-gate commit + `handoff.md` protocol.
2. `tasks/plan.md` and `tasks/todo.md` — Milestone 6 **Tasks 19–22** completion, dependency order (`Task 22` -> `Task 23` -> `Checkpoint 6`), and **Task 23 (`Personalized Greeting, Initials Avatar Badge, /account Name & Change Password Editing, and Full E2E Suite`)** acceptance criteria.
3. `docs/intent/saintly.md` and `docs/spec/saintly-v1.md` — load the Milestone 6 sections needed for Task 23:
   - **Section 2 (`Brand Identity & Design System`):** WCAG AA Light/Dark tokens (`--gold-ink` `#8a6314`, `--gold-ui` `#9e7118`, `--ok` `#146c36`/`#4ade80`, zero `#d6a644` on light surfaces) and `>= 44×44px` tap targets.
   - **Section 3 (`Primary Reader Tabs` & `Detail, Reader, Auth & Sharing Routes` -> `/`, `/saints`, `/prayers`, `/favourites`, `/account`):** `"Good morning, [FirstName]"` (local time-of-day aware), top-right `>= 44×44px` Account initials badge (`"MS"`, falling back to profile icon), editable **First Name & Last Name**, and collapsible **Change Password** (verifies current password before updating via `PasswordChecklist`).
   - **Section 8 (`Testing Strategy`) & Section 9 (`Testable Success Criteria`):** Playwright E2E coverage across Landing Page, 3-step `/register`, personalized greeting, Sign Out purge, existence-aware `/login`, 3-step `/forgot-password`, and `/account` name/password updates.
4. Existing pattern files in `src/` and `e2e/` to mirror:
   - `src/app/(reader)/page.tsx` and `src/app/(reader)/layout.tsx` (Today header & primary tab headers).
   - `src/app/(reader)/account/actions.ts` and `src/components/reader/AccountSettings.tsx` (current `/account` Server Actions & settings UI).
   - `src/components/auth/PasswordChecklist.tsx` (reused directly inside `/account` collapsible Change Password) and `e2e/auth-and-og.spec.ts` / `e2e/helpers/e2e-fixtures.ts` (E2E auth fixtures and flows).

---

## 2. Current Project & Review/Git State

- **Active Milestone:** Milestone 6 — *Overview Landing Page, Verified Email + Password Auth & Name Personalization* (`tasks/todo.md` Tasks 19–23).
- **Completed & Committed (`main`):**
  - **Milestones 1–5 (Tasks 1–18, Checkpoints 1–5):** Complete v1 devotional reader, `/admin` CMS, WhatsApp OG/Quote Cards, Serwist offline PWA + sign-out cache purge, 9-test Playwright E2E suite (`5214173`, `91b7381`), WCAG AA contrast audit + pre-paint theme/scale hydration + Stage 2 runbook (`020c9e5`, `d9369a4`).
  - **Milestone 6 Spec, Runbook & Plan:** `docs/intent/saintly.md`, `docs/spec/saintly-v1.md`, `docs/deployment-runbook.md` (`a68e3f9`), and `tasks/plan.md` / `tasks/todo.md` (`e9ae9f9`).
  - **Milestone 6, Task 19 & `/swarm` Rule:** Schema migration `20261130000001_auth_names_and_password_state.sql`, `database.types.ts`, `password-schemas.ts`, `server-auth.ts`, `safe-next-path.ts`, seed & RLS updates (`9bedaa2`), plus `AGENTS.md` `/swarm` rules & Task 19 tracking (`8b81373`).
  - **Milestone 6, Task 20:** Responsive `960px` `LandingPage` on signed-out `/`, pure RSC `SignInGate` shared-link preview gate, `/register` & `/forgot-password` SW `NetworkOnly` rules, and unit/RSC tests (`4c55a9c`, tracking `c5599a7`).
  - **Milestone 6, Task 21:** WCAG AA `--ok` token, reusable `PasswordChecklist`, 3-step guided `/register` Server Actions + `RegisterForm` + `/register/page.tsx`, and 13 unit/integration tests (`4e76aca`, tracking `7663c96`).
  - **Milestone 6, Task 22:** Existence-aware Email + Password `/login` (`loginWithPasswordAction`, reworked `LoginForm`, `/login/page.tsx`), 3-step `/forgot-password` recovery reusing `PasswordChecklist`, `/auth/callback` unfinished-account routing to `/register`, and 21 auth/login unit tests (`6bbf2f0`).
- **Latest Feature Commit:** `6bbf2f0` (`feat: add existence-aware password login and 6-digit forgot-password recovery`, followed by this tracking commit).
- **Review / Git State:** `Committed & clean — ready for Task 23` (`public/sw.js` is gitignored; `dummy.md` remains an untracked local user note — keep unstaged and untouched).

---

## 3. Where & What to Work On Next

### Next Unblocked Task
- **Task 23: `Personalized Greeting, Initials Avatar Badge, /account Name & Change Password Editing, and Full E2E Suite`**
  - **Dependencies:** Tasks 20, 21, 22 (satisfied).
  - **Milestone Gate:** Completing Task 23 satisfies **Checkpoint 6 (Milestone 6 Complete)**.

### Orchestration & Disjoint File Ownership Plan
- **Option A — 2 parallel `/swarm` workers (`workspace: "share"`) followed by sequential E2E integration**, or **Option B — 1 sequential worker** (simplest outside `/swarm` via 1 dedicated `self` subagent):
  - **Slice 23a — Personalized Greeting & Initials Badge (Reader Headers):**
    - `src/components/reader/AccountAvatarLink.tsx` (CREATE — `>= 44×44px` initials badge using `getUserInitials` from `@/lib/auth/password-schemas`, falling back to profile icon)
    - `src/app/(reader)/page.tsx` (UPDATE — time-of-day aware `"Good morning, [FirstName]"` / `"Good afternoon, [FirstName]"` / `"Good evening, [FirstName]"` greeting + `AccountAvatarLink`)
    - `src/app/(reader)/saints/page.tsx`, `src/app/(reader)/prayers/page.tsx`, `src/app/(reader)/favourites/page.tsx` (and/or `src/app/(reader)/layout.tsx`) — surface `AccountAvatarLink` across all 4 primary tab headers
    - `tests/unit/reader-today-and-shell.test.tsx` (UPDATE — cover personalized greeting & initials badge fallback)
  - **Slice 23b — `/account` Name Editing & Collapsible Change Password:**
    - `src/app/(reader)/account/actions.ts` (UPDATE — add `updateProfileNamesAction` validating `ProfileNamesSchema` + syncing `first_name`, `last_name`, `display_name`, and `changePasswordAction` verifying current password via `signInWithPassword` before updating via `service_role` + `password_configured = true`)
    - `src/app/(reader)/account/page.tsx` (UPDATE — pass `firstName`, `lastName`, `displayName`, `email` to `AccountSettings`)
    - `src/components/reader/AccountSettings.tsx` (UPDATE — display full name + email, editable First/Last Name form, collapsible Change Password card reusing `PasswordChecklist`)
    - `tests/unit/purge-and-account.test.tsx` (UPDATE — test name editing and current-password-verified Change Password)
  - **Slice 23c — Playwright E2E Suite & Full Milestone 6 Verification (runs after 23a & 23b merge):**
    - `e2e/helpers/e2e-fixtures.ts`, `e2e/auth-and-og.spec.ts` (and any auth helper calls in `e2e/reader-and-novena.spec.ts`, `e2e/offline-and-signout.spec.ts`, `e2e/admin-cms.spec.ts` migrated from legacy OTP login to Email + Password / seeded `SaintlyDemo123`)
- **Coordinator-owned tracking files:** `tasks/plan.md`, `tasks/todo.md`, `handoff.md`.

### Key Acceptance Criteria, Verification & Watchouts
- **Greeting & initials rules:** Use `getUserInitials` and `formatFullName` from `@/lib/auth/password-schemas`; fall back cleanly when `first_name` is blank; do **not** personalize Novena or Favourites section headings (`docs/intent/saintly.md` Out of Scope).
- **Change Password security:** Must verify the user's current password (e.g., server-side `signInWithPassword` against the authenticated user's email) before updating to the new password validated with `PasswordWithConfirmSchema`, and keep `PasswordChecklist` reused directly.
- **Local Supabase + Mailpit required for E2E & RLS:** Start local stack (`npx supabase start`), ensure migrations + seed are current (`npx supabase db push && npm run seed`), then run the full Milestone 6 verification gate:
  - `npm run lint`
  - `npm run typecheck`
  - `npm test` (including `tests/unit/contrast.test.ts`)
  - `npm run test:rls`
  - `npm run test:e2e`
  - `npm run build`
