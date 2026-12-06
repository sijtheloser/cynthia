# SAINTLY — Session Handoff

## 1. Read First (Required Documentation Before Any Work)

Before making any edits, spawning `/swarm` workers, or creating commits, read these files in order:

1. `AGENTS.md` — mandatory coding conventions, verification commands (`npm run lint`, `npm run typecheck`, `npm test`, `npm run test:rls`, `npm run test:e2e`, `npm run build`), security invariants, `/swarm` orchestration rules, and review-gate commit + `handoff.md` protocol.
2. `tasks/plan.md`, `tasks/todo.md`, and `tasks/saints-calendar.md` — complete 28-task roadmap across Milestones 1–7, Checkpoint 7 status, and live metadata-only liturgical calendar ledger.
3. `docs/spec/saintly-v1.md` (**Section 9: Success Criteria & Pre-Build Decisions**) and `docs/intent/saintly.md` — confirmed product scope and v1 launch boundaries.
4. `docs/deployment-runbook.md` — Stage 2 production deployment guide (Cloudflare `.com`/`.app` domain, Resend `mail.<domain>` SPF/DKIM/DMARC, Supabase Pro, Cloudflare Turnstile, Vercel env vars, catalog seeding/optional saint sync, and curator onboarding).
5. `.agents/skills/add-saint/SKILL.md` — 4-mode `/add-saint` workflow (manual paste, verified single-date lookup, `/swarm` parallel date-range pipeline with mandatory `fact-checker`, and `imports/portraits/` sync).

---

## 2. Current Project & Review/Git State

- **Active Milestone:** Milestone 7 — *Full Liturgical-Year Saints Catalog, Expanded Prayers & Standalone Novenas* (`tasks/todo.md` **Tasks 24–28 & Checkpoint 7 Complete**).
- **Completed & Committed (`main`):**
  - **Milestones 1–6 (Tasks 1–23, Checkpoints 1–6):** Complete v1 devotional reader, `/admin` CMS, WhatsApp OG/Quote Cards, Serwist offline PWA, responsive `960px` Landing Page, 3-step verified Email + Password auth, and First/Last Name personalization (`484c321`, tracking `a47bab2`).
  - **Milestone 7 Docs & Plan:** `docs/intent/saintly.md`, `docs/spec/saintly-v1.md`, `docs/deployment-runbook.md` (`8eee87e`), plus `tasks/plan.md`, `tasks/todo.md`, `handoff.md` (`95a0473`).
  - **Milestone 7 Core Implementation, OG Resilience Fix & Full Test Suite (`14a0a1f`):** Tasks 24–28 (`standalone_novenas`, `user_standalone_novena_progress`, optional-portrait publish, `/prayers/novenas/[slug]`, unified Active Novenas, `/admin/novenas`, 365-day Saints/Admin pagination & filters, 24 daily prayers + 5 standalone novenas + curated saint prayers/novenas, `mycatholic-parser`, `import-mycatholic-saints.ts`, OG preview `console.warn` / slug-validation resilience, and full unit/RLS/Playwright E2E tests).
  - **`/add-saint` Skill, Date-Keyed Portrait Sync, Primary-Source Fetcher & Updated README (`e58a4cb`):** `.agents/skills/add-saint/SKILL.md`, `.gitignore` rules for `imports/*` (tracking only `imports/portraits/README.md`), `src/lib/saints/{local-portraits,calendar-ledger,source-fetcher}.ts`, `scripts/{upsert-saint,fetch-saint-source}.ts`, `package.json` scripts, unit tests, and rewritten root `README.md`.
  - **Tracking & Calendar Ledger (`0db8876`):** `tasks/plan.md`, `tasks/todo.md`, `tasks/saints-calendar.md`, and `handoff.md`.
  - **December 1–15 Saints Calendar Sync:** Added and independently fact-checked 14 new saints (`12-01`..`12-07`, `12-09`..`12-15`, skipping already-populated `12-08`) via `/swarm` `/add-saint`, syncing `tasks/saints-calendar.md` to `22 / 366` dates.
- **Review / Git State:** `Committed & pushed to origin/main — Milestone 7 (Checkpoint 7) complete` (verified: `npm run lint` PASS, `npm run typecheck` PASS, `npm test` 25/25 files / 202/202 tests including `contrast.test.ts`, `npm run test:rls` 7/7, `NO_PROXY=localhost,127.0.0.1,::1 npm run test:e2e` 13/13, `npm run build` PASS; `dummy.md` remains an untracked local user note — keep unstaged and untouched).

---

## 3. Where & What to Work On Next

### Next Work Options
1. **Populate Liturgical-Year Saints & Portraits:**
   - Use `/add-saint` (manual paste from `mycatholic.life` or `/swarm invoke add-saint skill for <date range>` gated by a mandatory dedicated `fact-checker` worker) — reads `tasks/saints-calendar.md` first to skip already-populated dates (`22 / 366` currently in local Supabase, including all of `12-01`..`12-15`) and auto-syncs `tasks/saints-calendar.md` on every write.
   - Drop date-named portrait photos (`MM-DD.<ext>` or `MM-DD-<slug>.<ext>`) into `.gitignore`d `imports/portraits/` and run `npm run sync:portraits` (`-- --force` to replace existing).
2. **Stage 2 Production Launch:**
   - Follow `docs/deployment-runbook.md` (Cloudflare `.com`/`.app` domain + DNS, Resend `mail.<domain>` SPF/DKIM/DMARC, Supabase Pro + `npx supabase db push` + `npm run seed` + migrating/syncing saints & portraits, Cloudflare Turnstile, Vercel env vars including `INITIAL_ADMIN_EMAILS`, and curator onboarding).
   - Ask the user before running `git push` (`git -c http.sslBackend=openssl push origin main` on Windows hosts using `GIT_SSL_CAINFO`).

### Environment & Verification Notes
- On Windows hosts with `http_proxy`/`https_proxy` set, pass `NO_PROXY=localhost,127.0.0.1,::1` when running `npm run test:e2e`.
- Run `npx supabase ...`, `npm run seed`, `npm run upsert:saint`, `npm run sync:portraits`, `npm run sync:calendar`, `npm run fetch:saint-source`, `npm run test:rls`, and `npm run test:e2e` with `BypassSandbox: true`.
- Keep `dummy.md` untracked and unstaged.
