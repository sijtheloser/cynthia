# SAINTLY — Session Handoff

## 1. Read First (Required Documentation Before Any Work)

Before making any edits, dispatching subagents, or running mutations, read these files in order:

1. `AGENTS.md` — mandatory coding conventions, RSC vs. client boundaries, 5-step Server Action pattern, subagent concurrency & disjoint file ownership rules, verification commands, and review-gate commit + `handoff.md` protocol.
2. `tasks/plan.md` and `tasks/todo.md` — Milestone 4 (**Tasks 13–15**) dependency graph, Checkpoint 4 requirements, and acceptance criteria.
3. `docs/spec/saintly-v1.md` — load **only** the sections required for Milestone 4 Task 13:
   - **Section 2 (`Brand Identity & Design System`)**: wide `1120px` admin workspace shell, Marian tokens (`--action`, `--action-outline`, `--gold-ink`, `--gold-ui`, `--bg`, `--surface`, `--line`), and light/midnight-navy dark modes.
   - **Section 3 (`Admin CMS Routes (/admin)`)**: `/admin` overview dashboard, portrait upload rules (`JPEG/PNG/WebP/HEIC/HEIF` up to `15 MB`, `sharp` magic-byte check, EXIF/GPS strip, max `1600px`, baseline `.jpg`, `<uuid>.jpg`, dark-clamped tint extraction `<= 0.18` relative luminance, orphan cleanup, tap-to-center focal point).
   - **Section 5 (`Database Schema, Storage & RLS Policies`)**: `saints`, `daily_prayers`, `admin_save_saint` RPC, `public.is_admin()`, and `saint-portraits` storage policies.
   - **Section 8 (`Code Style` & `Testing Strategy`)**: discriminated Draft/Publish Zod schemas, security mandates, and `src/lib/` unit test targets.
4. Existing pattern files in `src/` to mirror:
   - `src/lib/auth/guards.ts` — `requireAdmin()` server guard using `supabase.auth.getUser()`.
   - `src/app/(reader)/saints/actions.ts` and `src/lib/saints/user-actions.ts` — 5-step Server Action pattern (`requireUser` / `requireAdmin` + `zod` + sanitized DB errors + `revalidatePath` + discriminated `ActionResult`).
   - `src/components/reader/SaintPortrait.tsx` — `getSaintPortraitUrl()` and `portrait_pos_x` / `portrait_pos_y` focal-point positioning.

---

## 2. Current Project & Review/Git State

- **Active Milestone:** Milestone 4 — *Curator `/admin` CMS Slices* (`tasks/todo.md` Tasks 13–15).
- **Completed & Committed:**
  - **Milestone 1 (Tasks 1–3, Checkpoint 1):** Foundation, Marian design tokens, domain helpers, Supabase config, v1 PostgreSQL schema/RLS migration & TypeScript types.
  - **Milestone 2 (Tasks 4–7, Checkpoint 2):** Auth clients/guards, 6-digit Email OTP + Turnstile + Google login + Sign-In Gate, bundled seed assets/script + RLS integration tests, `/account` preferences & Sign-Out purge (`44c2cf4`).
  - **Milestone 3 (Tasks 8–12, Checkpoint 3):** Cozy `480px` Reader Shell, Today (`/`), Saints Library & Detail (`/saints/**`), Unified Prayers Hub & Distraction-Free Reader (`/prayers/**`, `/saints/[slug]/prayers/[prayerSlug]`), 9-Day Novena `5+4` Tracker (`/saints/[slug]/novena`), Synced Favourites (`/favourites`), and Node + `sharp` `< 200 KB` JPEG WhatsApp OG / `1080×1350` Quote Card (`/api/og/saint/[slug]`) (`ff16a7a`, `cf56f53`).
  - **Session Continuity Docs & Skill:** `AGENTS.md` handoff protocol + read-only `/handoff` skill (`8035b07`).
- **Latest Committed `HEAD`:** `cf56f53` (plus Milestone 3 Checkpoint 3 tracking update).
- **Review / Git State:** `Committed & clean — ready for next task` (untracked `dummy.md` local test-accounts notes file intentionally kept unstaged).

---

## 3. Where & What to Work On Next

### Next Unblocked Task (Milestone 4 — Task 13)
- **Task 13 — Responsive Admin Shell, Overview Dashboard & `sharp` Portrait Upload Pipeline + `FocalPointPicker`**
  - *Owned files:* `src/lib/saints/tint.ts`, `src/lib/saints/admin-queries.ts`, `src/app/admin/actions/upload-portrait.ts`, `src/components/admin/FocalPointPicker.tsx`, `src/app/admin/layout.tsx`, `src/app/admin/page.tsx`, `tests/unit/admin-upload-and-tint.test.ts`, `tests/unit/focal-point-picker.test.tsx`.

### Orchestration & Disjoint File Ownership Plan
- Run **1 sequential agent** for **Task 13** first, because both **Task 14** (Saint Editor) and **Task 15** (Daily Prayers Editor) depend on the `/admin` layout shell and Task 13 components.
- Once Task 13 completes and verifies, **Task 14** and **Task 15** can run concurrently as **2 parallel subagents** with disjoint write scopes.

### Key Acceptance Criteria, Verification & Watchouts
- **Auth & RLS defense-in-depth:** Check `requireAdmin()` (`supabase.auth.getUser()`) in `src/app/admin/layout.tsx`, every `/admin/**/page.tsx`, and every upload/delete action; `middleware.ts` already redirects non-admins from `/admin/**` to `/`.
- **Upload & `sharp` invariants:** Validate magic bytes (`JPEG/PNG/WebP/HEIC/HEIF`) up to `15 MB`, strip all EXIF/GPS metadata, resize max `1600px`, encode baseline `.jpg` (`<= 5 MB` bucket limit), save as immutable `<uuid>.jpg` in `saint-portraits`, clamp extracted `tint_primary` / `tint_secondary` to `<= 0.18` relative luminance, and clean up replaced/orphan files safely.
- **Tap-to-center `FocalPointPicker`:** Tapping/clicking the portrait preview sets `portrait_pos_x` / `portrait_pos_y` (`0..100` integer percentages) with keyboard-accessible adjustments and `>= 44×44px` controls.
- **Concurrent Windows build note:** When `npm run dev` (`next dev --turbopack`) is running in another terminal on Windows, `.next/build/chunks/*` can raise `EPERM` during `next build`'s `recursiveDelete`; run `$env:NEXT_DIST_DIR = 'build'; npm run build` (and clean up `build/` + verify `tsconfig.json` has not gained `build/types/**/*.ts`), or stop `npm run dev` before running bare `npm run build`.
