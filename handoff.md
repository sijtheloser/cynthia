# SAINTLY — Session Handoff

## 1. Read First (Required Documentation Before Any Work)

Before making any edits, spawning `/swarm` workers, or running migrations, read these files in order:

1. `AGENTS.md` — mandatory coding conventions, verification commands (`npm run lint`, `npm run typecheck`, `npm test`, `npm run test:rls`, `npm run test:e2e`, `npm run build`), security invariants, **`/swarm` multi-agent concurrency** (`Task 20 ║ Task 21` parallel `/swarm` workers -> `Task 22` -> `Task 23`), and review-gate commit + `handoff.md` protocol.
2. `tasks/plan.md` and `tasks/todo.md` — Milestone 6 **Task 19** completion and **Task 20 (`Responsive Overview Landing Page & Shared-Link Preview Gate`)** + **Task 21 (`3-Step Guided Registration & Live PasswordChecklist`)** acceptance criteria and disjoint file scopes.
3. `docs/intent/saintly.md` and `docs/spec/saintly-v1.md` — load the Milestone 6 sections needed for Tasks 20 & 21:
   - **Section 2 (`Brand Identity & Design System` & `Responsive Shell Split`)**: Light/Dark WCAG AA tokens (`--gold-ink` `#8a6314`, `--gold-ui` `#9e7118`, zero `#d6a644` on light surfaces), `>= 44×44px` tap targets, and `960px` signed-out `/` Landing Page vs `480px` auth/reader shell.
   - **Section 3 (`Information Architecture, Routes & Screen Map`)**: Landing Page `/`, Preview `SignInGate` (preserving HTTP `200`, `Cache-Control: private, no-store`, `X-Saintly-Auth: gate`, and WhatsApp OG metadata), and 3-step `/register` with live 4-rule password checklist.
   - **Section 7 (`PWA & Offline Architecture`)**: `NetworkOnly` routes (`/register`, `/forgot-password`, `/login`, `/auth/**`, `/account`, `/admin/**`).
4. Existing pattern files in `src/` to mirror:
   - `src/lib/auth/password-schemas.ts` (client-safe 4-rule checklist, Zod schemas, `getUserInitials`) and `src/lib/auth/server-auth.ts` (server-only `verifyTurnstileToken` & `lookupProfileByEmail`).
   - `src/components/reader/SignInGate.tsx`, `src/app/(reader)/page.tsx`, and `src/app/sw.ts` (for Task 20).
   - `src/components/auth/LoginForm.tsx` (Turnstile mount pattern) and `src/lib/auth/guards.ts` (`promoteVerifiedInitialAdmin`, for Task 21).

---

## 2. Current Project & Review/Git State

- **Active Milestone:** Milestone 6 — *Overview Landing Page, Verified Email + Password Auth & Name Personalization* (`tasks/todo.md` Tasks 19–23; **Task 19** committed cleanly, ready for parallel **Task 20 ║ Task 21** via `/swarm`).
- **Completed & Committed (`main`):**
  - **Milestones 1–5 (Tasks 1–18, Checkpoints 1–5):** Complete v1 devotional reader, `/admin` CMS, WhatsApp OG/Quote Cards, Serwist offline PWA + sign-out cache purge, 9-test Playwright E2E suite (`5214173`, `91b7381`), WCAG AA contrast audit + pre-paint theme/scale hydration + Stage 2 runbook (`020c9e5`, `d9369a4`).
  - **Milestone 6 Spec, Runbook & Plan:** `docs/intent/saintly.md`, `docs/spec/saintly-v1.md`, `docs/deployment-runbook.md` (`a68e3f9`), and `tasks/plan.md` / `tasks/todo.md` (`e9ae9f9`).
  - **Milestone 6, Task 19:** `20261130000001_auth_names_and_password_state.sql` migration, `database.types.ts`, client-safe `password-schemas.ts`, server-only `server-auth.ts` (`verifyTurnstileToken`, `lookupProfileByEmail`), hardened `safeNextPath`, local demo seed updates, and unit + RLS tests (`9bedaa2`).
- **Latest Committed `HEAD`:** `9bedaa2` (`feat: add profile name and password schema, auth helpers, and RLS checks`, followed by this tracking commit).
- **Review / Git State:** `Committed & clean — ready for Tasks 20 & 21` (`public/sw.js` generated on build is gitignored; `dummy.md` remains an untracked local user note, keep unstaged and untouched).

---

## 3. Where & What to Work On Next

### Next Unblocked Tasks (Milestone 6 — Tasks 20 & 21 in Parallel via `/swarm`)
- **Orchestration (`AGENTS.md` Section 4 — `/swarm`):** Once the user invokes `/swarm`, spawn **2 dedicated `/swarm` workers concurrently (`workspace: "share"`)** with strictly disjoint file ownership (merge both workspaces into the coordinator working copy and run full Section 2 verification before retiring workers):
  - **Swarm Worker 1 (`task20-landing`) — Task 20 (`Responsive Overview Landing Page & Refactored Shared-Link Preview Gate`):**
    - Owns: `src/components/reader/LandingPage.tsx`, `src/components/reader/SignInGate.tsx`, `src/app/(reader)/page.tsx`, `src/app/sw.ts`, `tests/unit/landing-and-gate.test.tsx`.
  - **Swarm Worker 2 (`task21-register`) — Task 21 (`3-Step Guided Registration & Live PasswordChecklist`):**
    - Owns: `src/components/auth/PasswordChecklist.tsx`, `src/app/(auth)/register/actions.ts`, `src/components/auth/RegisterForm.tsx`, `src/app/(auth)/register/page.tsx`, `tests/unit/register-flow.test.tsx`.
- **Blocked until Tasks 20 & 21 finish:** Task 22 (reuses `PasswordChecklist`) and Task 23.

### Key Verification & Watchouts
- **Client/Server boundary (`AGENTS.md` Section 3):** Client components (`RegisterForm.tsx`, `PasswordChecklist.tsx`, `LandingPage.tsx`) import ONLY from `@/lib/auth/password-schemas` (never `@/lib/auth/server-auth` or `@/lib/supabase/admin`).
- **Contrast guardrail (`tests/unit/contrast.test.ts`):** Never hardcode `#d6a644` anywhere in `src/app/**` or `src/components/**`, and always use `borderColor: 'var(--gold-ui)'` (never `var(--gold)`) on `--gold-soft` alert banners.
- **Concurrent Windows build note:** Use `$env:NEXT_DIST_DIR = 'build'; npm run build` with `BypassSandbox: true`, then remove `build/` and keep `tsconfig.json` clean without `build/types/**/*.ts`.
