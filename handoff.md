# SAINTLY — Session Handoff

## 1. Read First (Required Documentation Before Any Work)

Before making any edits, spawning `/swarm` workers, or creating commits, read these files in order:

1. `AGENTS.md` — mandatory coding conventions, verification commands (`npm run lint`, `npm run typecheck`, `npm test`, `npm run test:rls`, `npm run test:e2e`, `npm run build`), security invariants, `/swarm` orchestration rules, and review-gate commit + `handoff.md` protocol.
2. `tasks/plan.md` and `tasks/todo.md` — complete 23-task roadmap across Milestones 1–6 and Checkpoint 6 verification status.
3. `docs/spec/saintly-v1.md` (**Section 9: Success Criteria & Pre-Build Decisions**) and `docs/intent/saintly.md` — confirmed product scope and v1 launch boundaries.
4. `docs/deployment-runbook.md` — Stage 2 production deployment guide (Cloudflare `.com`/`.app` domain, Resend `mail.<domain>` SPF/DKIM/DMARC, Supabase Pro, Cloudflare Turnstile, Vercel env vars, and curator onboarding).

---

## 2. Current Project & Review/Git State

- **Active Milestone:** Milestone 6 — *Overview Landing Page, Verified Email + Password Auth & Name Personalization* (`tasks/todo.md` Tasks 19–23, **Checkpoint 6 Complete**).
- **Completed & Committed (`main`):**
  - **Milestones 1–5 (Tasks 1–18, Checkpoints 1–5):** Complete v1 devotional reader, `/admin` CMS, WhatsApp OG/Quote Cards, Serwist offline PWA + sign-out cache purge, Playwright E2E suite (`5214173`, `91b7381`), WCAG AA contrast audit + pre-paint theme/scale hydration + Stage 2 runbook (`020c9e5`, `d9369a4`).
  - **Milestone 6 Spec, Runbook & Plan:** `docs/intent/saintly.md`, `docs/spec/saintly-v1.md`, `docs/deployment-runbook.md` (`a68e3f9`), and `tasks/plan.md` / `tasks/todo.md` (`e9ae9f9`).
  - **Milestone 6, Task 19 & `/swarm` Rule:** Schema migration `20261130000001_auth_names_and_password_state.sql`, `database.types.ts`, `password-schemas.ts`, `server-auth.ts`, `safe-next-path.ts`, seed & RLS updates (`9bedaa2`), plus `AGENTS.md` `/swarm` rules & Task 19 tracking (`8b81373`).
  - **Milestone 6, Task 20:** Responsive `960px` `LandingPage` on signed-out `/`, pure RSC `SignInGate` shared-link preview gate, `/register` & `/forgot-password` SW `NetworkOnly` rules, and unit/RSC tests (`4c55a9c`, tracking `c5599a7`).
  - **Milestone 6, Task 21:** WCAG AA `--ok` token, reusable `PasswordChecklist`, 3-step guided `/register` Server Actions + `RegisterForm` + `/register/page.tsx`, and 13 unit/integration tests (`4e76aca`, tracking `7663c96`).
  - **Milestone 6, Task 22:** Existence-aware Email + Password `/login`, 3-step `/forgot-password` recovery, `/auth/callback` unfinished-account routing to `/register`, and 21 auth/login unit tests (`6bbf2f0`, tracking `2058f81`).
  - **Milestone 6, Task 23 & Checkpoint 6:** Time-of-day personalized Today greeting, reusable `>= 44×44px` `AccountAvatarLink` initials badge across `/`, `/saints`, `/prayers`, and `/favourites`, `/account` First/Last Name editing + current-password-verified collapsible Change Password reusing `PasswordChecklist`, GoTrue session-preserving `supabase.auth.updateUser` across `/register`, `/forgot-password`, and `/account`, and full Milestone 6 unit/RLS/Playwright E2E verification (`484c321`).
- **Latest Feature Commit:** `484c321` (`feat: add personalized greeting, initials avatar badge, account name/password editing, and Milestone 6 E2E suite`, followed by this tracking commit).
- **Review / Git State:** `Committed & clean — Milestone 6 (Checkpoint 6) complete` (`npm run lint` 0 errors, `npm run typecheck` 0 errors, `npm test` 21/21 files / 171 tests including `contrast.test.ts`, `npm run test:rls` 6/6 tests, `npm run test:e2e` 10/10 Playwright tests, `npm run build` clean; `public/sw.js` and `.next-e2e/` are gitignored; `dummy.md` remains an untracked local user note — keep unstaged and untouched).

---

## 3. Where & What to Work On Next

### Next Stage — Stage 2 Production Launch
- **All 23 implementation tasks across Milestones 1–6 are complete and committed locally on `main`.**
- Follow `docs/deployment-runbook.md` for **Stage 2 Production Launch** (custom domain registration/DNS on Cloudflare, Resend `mail.<domain>` SPF/DKIM/DMARC, Supabase Pro project + migrations + seed, Cloudflare Turnstile keys, Vercel deployment + env vars including `INITIAL_ADMIN_EMAILS`, and curator onboarding).

### Environment & Verification Notes
- Local Supabase containers are currently running (`npx supabase stop` stops them when finished testing).
- On Windows hosts with `http_proxy`/`https_proxy` set, pass `NO_PROXY=localhost,127.0.0.1,::1` when running `npm run test:e2e` so Playwright's `webServer` probe connects directly to `localhost:3100` while external Turnstile/font requests continue using the system proxy.
