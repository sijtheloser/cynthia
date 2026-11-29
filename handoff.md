# SAINTLY — Session Handoff

## 1. Read First (Required Documentation Before Any Work)

Before making any edits, dispatching subagents, or running mutations, read these files in order:

1. `AGENTS.md` — mandatory coding conventions, RSC vs. client boundaries, 5-step Server Action pattern, subagent concurrency & disjoint file ownership rules, verification commands, and review-gate commit + `handoff.md` protocol.
2. `tasks/plan.md` and `tasks/todo.md` — Milestone 4 (**Tasks 13–15**) progress, Tasks 14 and 15 acceptance criteria, and Checkpoint 4 requirements.
3. `docs/spec/saintly-v1.md` — load **only** the sections required for Milestone 4 Tasks 14–15:
   - **Section 2 (`Brand Identity & Design System`)**: `>= 960px` split Form + `390px` Mobile Preview vs `< 960px` sticky `Edit | Live Preview` toggle, `--reader-scale` on `.prayer-text` and `.prose`, and WCAG AA Marian tokens (`--action`, `--action-ink`, `--action-outline`, `--gold-ink`, `--gold-ui`).
   - **Section 3 (`Admin CMS Routes (/admin)`)**: `/admin/saints`, `/admin/saints/new`, `/admin/saints/[id]`, `/admin/prayers`, `/admin/prayers/new`, `/admin/prayers/[id]`, NFD auto-slugging locked after `published_at` is set, Draft vs Publish completeness rules, unpublish preserving `published_at`, and delete with storage cleanup.
   - **Section 5 (`Database Schema, Storage & RLS Policies`)**: `saints`, `saint_prayers`, `saint_novenas`, `daily_prayers`, and transactional `public.admin_save_saint(p_saint, p_prayers, p_novena)` RPC.
   - **Section 8 (`Code Style`)**: representative discriminated `SaintDraftSchema` / `SaintPublishSchema` + `admin_save_saint` Server Action pattern and full route + OG cache revalidation list.
4. Existing pattern files in `src/` to mirror:
   - `src/app/admin/layout.tsx` and `src/app/admin/actions/upload-portrait.ts` — `requireAdmin()`, orphan portrait cleanup, and `/admin` navigation header.
   - `src/components/admin/FocalPointPicker.tsx` — interactive portrait uploader & focal-point callbacks to embed inside `SaintForm.tsx`.
   - `src/components/reader/SaintDetailView.tsx` and `src/components/reader/PrayerReader.tsx` — live mobile rendering and `(parenthetical)` rubric styling.

---

## 2. Current Project & Review/Git State

- **Active Milestone:** Milestone 4 — *Curator `/admin` CMS Slices* (`tasks/todo.md` Tasks 13–15; Task 13 completed & committed, Tasks 14–15 next).
- **Completed & Committed:**
  - **Milestone 1 (Tasks 1–3, Checkpoint 1):** Foundation, design tokens, domain helpers, PostgreSQL schema/RLS migration & TypeScript types.
  - **Milestone 2 (Tasks 4–7, Checkpoint 2):** Auth guards, 6-digit Email OTP + Turnstile + Google login + Sign-In Gate, bundled seed assets/script + RLS integration tests, `/account` preferences & Sign-Out purge (`44c2cf4`).
  - **Milestone 3 (Tasks 8–12, Checkpoint 3):** Cozy `480px` Reader Shell, Today (`/`), Saints Library & Detail (`/saints/**`), Unified Prayers Hub & Distraction-Free Reader (`/prayers/**`, `/saints/[slug]/prayers/[prayerSlug]`), 9-Day Novena `5+4` Tracker (`/saints/[slug]/novena`), Synced Favourites (`/favourites`), and Node + `sharp` `< 200 KB` JPEG WhatsApp OG / `1080×1350` Quote Card (`/api/og/saint/[slug]`) (`ff16a7a`, `cf56f53`, `d605033`).
  - **Session Continuity Docs & Skill:** `AGENTS.md` handoff protocol + read-only `/handoff` skill (`8035b07`).
  - **Milestone 4, Task 13 (Admin Shell, Overview Dashboard & `sharp` Portrait Upload Pipeline + `FocalPointPicker`):** Implemented, verified, reviewed, and committed (`e854983`).
- **Latest Committed `HEAD`:** `e854983` (`feat: add responsive admin shell, overview dashboard, and sharp portrait upload pipeline`), followed by tracking commit marking Task 13 complete.
- **Review / Git State:** `Committed & clean — ready for next task` (`dummy.md` remains an untracked local user reference note; keep unstaged and untouched).

---

## 3. Where & What to Work On Next

### Next Unblocked Tasks (Milestone 4 — Tasks 14 and 15)
With Task 13 complete, Tasks **14** and **15** are independent and run in **2 concurrent subagents** with strictly disjoint file write scopes per `AGENTS.md` Section 4:

1. **Task 14 — Responsive Saint Editor (`>= 960px` Split / `< 960px` Toggle), Atomic `admin_save_saint` Save & Live Mobile Preview**
   - *Owned files:* `src/lib/saints/schemas.ts`, `src/app/admin/saints/page.tsx`, `src/app/admin/saints/new/page.tsx`, `src/app/admin/saints/[id]/page.tsx`, `src/app/admin/saints/actions.ts`, `src/components/admin/AdminSaintsListClient.tsx`, `src/components/admin/SaintForm.tsx`, `src/components/admin/MobileSaintPreview.tsx`, `tests/unit/admin-saint-schemas.test.ts`, `tests/unit/saint-form-preview.test.tsx`.
   - *Key invariants:* Discriminated Draft vs Publish Zod schemas; NFD auto-slugging via `slugifySaintName` with `-2` collision suffixing and strict lock once `published_at` is set; unpublish preserves `published_at`; delete cleans up orphan portraits in `saint-portraits`; embeds `FocalPointPicker`; `>= 960px` split Form + `390px` `MobileSaintPreview` and `< 960px` sticky `Edit | Live Preview` toggle; revalidates `/`, `/saints`, `/prayers`, `/favourites`, `/saints/[slug]`, `/saints/[slug]/prayers`, `/saints/[slug]/novena`, `/api/og/saint/[slug]`, and `/admin/**`.

2. **Task 15 — Daily Prayers & Devotions Admin Editor (`/admin/prayers/**`) with Live Preview**
   - *Owned files:* `src/lib/saints/prayer-schemas.ts`, `src/app/admin/prayers/page.tsx`, `src/app/admin/prayers/new/page.tsx`, `src/app/admin/prayers/[id]/page.tsx`, `src/app/admin/prayers/actions.ts`, `src/components/admin/AdminPrayersListClient.tsx`, `src/components/admin/PrayerForm.tsx`, `tests/unit/admin-prayer-editor.test.tsx`.
   - *Key invariants:* Manage all 4 categories (`morning`, `evening`, `devotion`, `common`) with sort order/reordering, live `390px` mobile reader preview honoring `(parenthetical)` rubrics (`isRubricLine`) and leaving `"Pray "` lines as normal prayer text, locked slug once `published_at` is set, and revalidation of `/`, `/prayers`, `/prayers/[slug]`, and `/admin/**`.

### Verification & Watchouts
- **Concurrent Windows build note:** When `npm run dev` (`next dev --turbopack`) is running in another terminal on Windows, run `$env:NEXT_DIST_DIR = 'build'; npm run build` (then remove `build/` and keep `tsconfig.json` clean without `build/types/**/*.ts`), plus `npm run lint`, `npm run typecheck`, and `npm test`.
- **Disjoint write scopes:** Neither Tasks 14 nor 15 subagents may modify `src/lib/saints/admin-queries.ts` or `src/app/admin/layout.tsx`.
