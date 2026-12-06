# SAINTLY — Session Handoff

## 1. Read First (Required Documentation Before Any Work)

Before making any edits, spawning `/swarm` workers, or creating commits, read these files in order:

1. `AGENTS.md` — mandatory coding conventions, verification commands (`npm run lint`, `npm run typecheck`, `npm test`, `npm run test:rls`, `npm run test:e2e`, `npm run build`), security invariants, `/swarm` orchestration rules, and review-gate commit + `handoff.md` protocol.
2. `tasks/plan.md` and `tasks/todo.md` — complete 28-task roadmap across Milestones 1–7, dependency graph, and Task 24–28 acceptance criteria.
3. `docs/spec/saintly-v1.md` (**Sections 3, 5, 6, 7, 8, and 9**) and `docs/intent/saintly.md` — authoritative Milestone 7 requirements for optional-portrait publishing, `standalone_novenas`, `user_standalone_novena_progress`, `get_standalone_novena_og_preview`, `/prayers/novenas/[slug]`, `/admin/novenas`, 365-day catalog scaling, expanded daily/saint prayers, and `scripts/import-mycatholic-saints.ts`.
4. Existing pattern files to mirror for **Task 24 (Slice 7.1)**:
   - `supabase/migrations/20261125000001_saintly_v1_schema.sql` (`saints_published_completeness`, `is_valid_novena_days`, `get_prayer_og_preview`, InitPlan RLS policies)
   - `src/lib/saints/schemas.ts` (`DraftPortraitPathSchema`, `SaintPublishBaseSchema`, `SaintNovenaInputSchema`, `formatZodActionError`)
   - `src/lib/supabase/database.types.ts` (table & RPC TypeScript contracts)

---

## 2. Current Project & Review/Git State

- **Active Milestone:** Milestone 7 — *Full Liturgical-Year Saints Catalog, Expanded Prayers & Standalone Novenas* (`tasks/todo.md` Tasks 24–28; documentation and plan updated, **no implementation started yet**).
- **Completed & Committed (`main`):**
  - **Milestones 1–5 (Tasks 1–18, Checkpoints 1–5):** Complete v1 devotional reader, `/admin` CMS, WhatsApp OG/Quote Cards, Serwist offline PWA + sign-out cache purge, Playwright E2E suite, WCAG AA contrast audit, and Stage 2 runbook.
  - **Milestone 6 (Tasks 19–23, Checkpoint 6):** Responsive `960px` Landing Page, shared-link WhatsApp OG + preview gate, 3-step verified `/register`, existence-aware Email + Password `/login` + `/forgot-password`, personalized greeting + initials avatar badge, `/account` Name & Change Password editing, and full unit/RLS/E2E verification (`484c321`, tracking `a47bab2`).
  - **Milestone 7 Docs & Plan:** `docs/intent/saintly.md`, `docs/spec/saintly-v1.md`, `docs/deployment-runbook.md` (`8eee87e`), plus `tasks/plan.md`, `tasks/todo.md`, and `handoff.md` (committed right after `8eee87e`).
- **Review / Git State:** `Committed & clean — ready for Task 24` (zero source code, SQL migrations, or `package.json` edits yet; untracked local user note `dummy.md` remains untouched — keep unstaged and untouched).

---

## 3. Where & What to Work On Next

### Next Unblocked Task (Milestone 7 — Active)
- **Task 24 (Slice 7.1):** *Additive Migration (`standalone_novenas`, `user_standalone_novena_progress`, Optional-Portrait Publish), DB Types & Zod Schemas*
  - Create `supabase/migrations/20261206000001_standalone_novenas_and_optional_portraits.sql`.
  - Update `src/lib/supabase/database.types.ts` and `src/lib/saints/schemas.ts` (`SaintPublishBaseSchema.portraitPath` -> `DraftPortraitPathSchema`).
  - Create `src/lib/saints/standalone-novena-schemas.ts`.

### Orchestration & Disjoint File Ownership Plan (Per `AGENTS.md` Section 4)
- **Task 24:** Single sequential worker (schema, DB types, and Zod contracts are upstream prerequisites for all subsequent slices).
- **Tasks 25, 26, and 27 (after Task 24 is verified):** Eligible to run concurrently via **`/swarm`** with up to 3 dedicated workers (`workspace: "share"`) on strictly disjoint write scopes:
  - Worker A (**Task 25**): `src/lib/saints/{queries,prayer-queries,novena-queries,user-actions}.ts`, `src/components/reader/{NovenaTracker,PrayersHubClient}.tsx`, `src/app/(reader)/{page,layout}.tsx`, `src/app/(reader)/prayers/novenas/[slug]/page.tsx`, `src/lib/offline/idb.ts`, `src/app/api/offline-pack/route.ts`, `src/components/reader/OfflineSyncProvider.tsx`.
  - Worker B (**Task 26**): `src/app/admin/novenas/**`, `src/components/admin/{StandaloneNovenaForm,AdminSaintsListClient,SaintForm}.tsx`, `src/app/admin/{layout,page}.tsx`, `src/lib/saints/admin-queries.ts`, `src/components/reader/SaintsLibraryClient.tsx`.
  - Worker C (**Task 27**): `src/lib/saints/{seed-data,novena-seed-data,mycatholic-parser}.ts`, `scripts/{seed,import-mycatholic-saints}.ts` *(coordinator updates `package.json`, `tasks/*`, and `handoff.md` centrally)*.
- **Task 28:** Single verification & test pass after Tasks 25–27 merge centrally.

### Key Acceptance Criteria, Verification & Watchouts
- **Zero new npm dependencies:** Build `mycatholic-parser.ts` and `import-mycatholic-saints.ts` using existing `tsx`, `sharp`, `zod`, and `@supabase/supabase-js`.
- **Third-party content & importer guardrails:** Keep verbatim `mycatholic.life` biographies out of Git; store `source_url` attribution; preserve canonical slugs (`joseph`, `anthony`, `padre-pio`, `therese`, `francis`); never bypass CAPTCHAs or anti-bot gates; support `--from-file=<json>` fallback; never wipe `user_novena_progress` or `user_favourites` on re-seed/re-import.
- **WCAG AA & Ergonomics:** Never emit `#d6a644` in `src/app/` or `src/components/` (use `--gold-ink`, `--gold-ui`, `--royal`, `--action`); keep all interactive controls including `5+4` novena buttons and filter/pagination controls `>= 44×44px`.
- **Windows Environment Notes:** Run `npx supabase ...`, `npm run seed`, `npm run test:rls`, and `npm run test:e2e` with `BypassSandbox: true`; pass `NO_PROXY=localhost,127.0.0.1,::1` when running Playwright E2E so `webServer` connects directly to `localhost:3100`.
