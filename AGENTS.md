# SAINTLY — Project Agent Guidelines

## 1. Project Context & Canonical Sources of Truth

- **Intent:** `docs/intent/saintly.md` — confirmed product goals, target audience, and non-goals.
- **Technical Spec:** `docs/spec/saintly-v1.md` — authoritative design tokens, routes, PostgreSQL schema/RLS, PWA rules, and security invariants.
- **Execution Tracking:** `tasks/plan.md` and `tasks/todo.md` — ordered milestones, vertical slices, and checkpoints.
- **Archived Prototype:** `prototype/` — read-only reference for copy, tone, and seed content; never modify files inside `prototype/`.

**Context discipline:** Before starting a task, load only the relevant section of `docs/spec/saintly-v1.md` plus 1–2 existing pattern files in `src/`. If code and spec ever conflict, stop and surface the conflict to the user rather than guessing.

---

## 2. Verification Commands

Run these checks before requesting a review or creating a commit:

```bash
npm run lint         # ESLint (Next.js core-web-vitals + TypeScript)
npm run typecheck    # tsc --noEmit --incremental false
npm test             # Vitest unit & integration suite
npm run build        # Production Next.js build
```

When working on database, auth, or end-to-end milestones, also verify as applicable:

```bash
npx supabase start   # Local Postgres, Auth, Storage, and Mailpit
npx supabase db push # Apply migrations in supabase/migrations/
npm run seed         # Idempotent seed from scripts/seed-assets/
npm run test:e2e     # Playwright E2E suite
```

---

## 3. Uniform Coding Patterns

### Naming, Exports & Imports
- **Files & folders:** `kebab-case` for folders and utility/lib modules (`src/lib/auth/safe-next-path.ts`); `PascalCase.tsx` for React components (`src/components/reader/NovenaTracker.tsx`).
- **Exports:** Use **named exports** for all components, hooks, and utilities. Reserve default exports strictly for Next.js App Router conventions (`page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`, `not-found.tsx`, `manifest.ts`, `route.ts`, `middleware.ts`).
- **Identifiers & Types:** `camelCase` for functions and variables; `PascalCase` for TypeScript types/interfaces and Zod schemas (`SaintPublishSchema`).
- **Imports & TypeScript:** Use `@/*` path aliases and explicit `import type` for type-only imports. Keep `strict: true` — zero `any` types and zero `@ts-ignore` suppressions.

### RSC vs. Client Boundary
- Build pages and layouts as **React Server Components** by default.
- Add `'use client'` strictly on leaf interactive components (forms, buttons, tabs, pickers, offline sync listeners).
- Never import `@/lib/supabase/server`, `@/lib/supabase/admin`, or `sharp` into any `'use client'` module.

### Uniform Server Action & API Mutation Pattern
Every mutation (`src/app/**/actions.ts` and `src/app/api/**`) follows this exact 5-step structure — authenticate via `getUser()`, validate with `zod`, mutate via DB/RPC with sanitized errors, revalidate all dependent paths, and return a discriminated result object (never throw raw Postgres errors to the UI):

```ts
'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireUser } from '@/lib/auth/guards';

const ToggleFavouriteSchema = z.object({
  saintId: z.string().uuid(),
  saintSlug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
});

export type ActionResult<T = Record<string, never>> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

export async function toggleFavouriteAction(
  rawInput: unknown,
): Promise<ActionResult<{ saved: boolean }>> {
  const { supabase, user } = await requireUser();
  const parsed = ToggleFavouriteSchema.safeParse(rawInput);

  if (!parsed.success) {
    return { ok: false, error: 'Invalid request.' };
  }

  const { saintId, saintSlug } = parsed.data;
  const { data: existing, error: lookupError } = await supabase
    .from('user_favourites')
    .select('saint_id')
    .eq('user_id', user.id)
    .eq('saint_id', saintId)
    .maybeSingle();

  if (lookupError) {
    console.error('toggleFavourite lookup failed', lookupError.code);
    return { ok: false, error: 'Could not update favourites. Please try again.' };
  }

  const mutation = existing
    ? await supabase.from('user_favourites').delete().eq('user_id', user.id).eq('saint_id', saintId)
    : await supabase.from('user_favourites').insert({ user_id: user.id, saint_id: saintId });

  if (mutation.error) {
    console.error('toggleFavourite write failed', mutation.error.code);
    return { ok: false, error: 'Could not update favourites. Please try again.' };
  }

  revalidatePath('/');
  revalidatePath('/favourites');
  revalidatePath(`/saints/${saintSlug}`);
  return { ok: true, saved: !existing };
}
```

### Uniform Data Query & Sign-In Gate Pattern
- **Reader queries:** Always pass `.eq('status', 'published')` explicitly (even when an admin views reader routes) and join `user_favourites` / `user_novena_progress` with `saints!inner(...)` so unpublishing a saint never produces null-join crashes or admin-only rotation drift.
- **Unauthenticated shareable routes (`/`, `/saints/**`, `/prayers/**`):** Never HTTP-`307` redirect crawlers. Emit Open Graph metadata from narrow `SECURITY DEFINER` RPCs (`get_saint_og_preview`, `get_prayer_og_preview`), check `await supabase.auth.getUser()`, and return HTTP `200` with `Cache-Control: private, no-store`, `X-Saintly-Auth: gate`, and zero protected content serialized into the RSC payload.

### Uniform Styling, Contrast & Ergonomics Pattern
- Use CSS custom properties defined in `src/app/globals.css` (`--royal`, `--action`, `--action-ink`, `--action-outline`, `--gold-ink`, `--gold-ui`, `--bg`, `--surface`, `--ink`, `--muted`, `--line`) instead of hardcoded hex values inside components.
- Never place `#d6a644` text on light `#ffffff` / `#f5f8fc` backgrounds (use `--gold-ink` `#8a6314` for light-surface text and `--gold-ui` `#9e7118` for light-surface UI graphics).
- Keep interactive controls at `>= 44×44px` (including the `5+4` novena day circles) and scale both `.prayer-text` and `.prose` with `--reader-scale`.

---

## 4. Multi-Agent Orchestration & Task Assignment

When executing work tracked in `tasks/plan.md` and `tasks/todo.md`, the primary agent acts as the **Orchestrator** — evaluating dependencies and file scopes, dispatching subagents, integrating outputs, running full verification, and managing user review gates.

### Assignment & Concurrency Rules
1. **Default — 1 Agent per Task:** Assign **1 dedicated agent per task** by default, providing a self-contained brief with acceptance criteria, relevant `docs/spec/saintly-v1.md` references, and explicit file ownership.
2. **Intra-Task Parallelism (Multiple Agents Within 1 Task):**
   - **Independent sub-tasks -> Multiple agents:** When a single task decomposes into independent sub-tasks that touch strictly disjoint files and do not depend on each other's outputs, the orchestrator may assign **multiple agents in parallel within that single task** (1 agent per independent sub-task) and integrate their results.
   - **Sequential sub-tasks exception -> Single agent only:** If a task's sub-tasks have sequential dependencies — where the first sub-task must finish before the next sub-task can proceed (for example, Task 1 requires scaffolding config, schemas, or shared types before later sub-tasks in Task 1 consume them, or sub-tasks touch the same file) — **assign only 1 agent** to complete all sub-tasks of that task in order.
3. **Inter-Task Scheduling (Across Tasks):**
   - **Dependent tasks -> Block until prerequisite completes:** Check `Dependencies` in `tasks/todo.md`, the Dependency Graph in `tasks/plan.md`, and `Files likely touched` before dispatching. If **Task 2 depends on Task 1** (or touches overlapping files), **Task 2 must NOT be started or assigned** because Task 1 is not yet complete. Wait until Task 1 is finished and verified before assigning Task 2.
   - **Independent tasks -> Assign agents concurrently:** Otherwise, if **Task 1 and Task 2 can be done at the same time** (all upstream prerequisites for both are satisfied, neither depends on the other, and their file sets are disjoint), **assign a dedicated agent to Task 1 and another dedicated agent to Task 2 concurrently**.

```text
Within 1 Task:
  Sub-task 1a ──► Sub-task 1b (sequential)  =>  1 Agent only (runs 1a then 1b)
  Sub-task 1a ║ Sub-task 1b   (independent) =>  Multiple Agents in parallel

Across Tasks:
  Task 1 ──► Task 2 (Task 2 depends on Task 1) =>  Run Task 1 only; hold Task 2 until Task 1 completes
  Task 1  ║  Task 2 (independent & disjoint)   =>  Assign 1 Agent to Task 1 + 1 Agent to Task 2 concurrently
```

### File Ownership & Central Integration
- **Disjoint write scopes:** Never assign two concurrent agents to modify the same file. Reserve shared tracking and root config files (`tasks/plan.md`, `tasks/todo.md`, `package.json`, `tsconfig.json`) for central updates by the orchestrator after worker agents finish.
- **Orchestrator verification gate:** Subagents run targeted checks on their slice and report back; the orchestrator runs the full verification suite (Section 2), updates `tasks/plan.md` and `tasks/todo.md`, and presents the completed work with explicit `What to Do Next` guidance per Section 5.

---

## 5. Version Control & Review-Gate Commit Protocol

**Mandatory rule:** Every reviewed and user-approved update MUST be committed to Git immediately upon approval, before starting the next task or milestone. Never accumulate multiple unreviewed milestones uncommitted, and never commit unapproved work without user confirmation.

Follow this 4-step lifecycle for every task/milestone:
1. **Implement & Verify:** Complete the scoped task (or concurrent batch of independent tasks within the active milestone) -> run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` -> update `tasks/plan.md` and `tasks/todo.md`.
2. **Present for Review & Next Steps:** Share a concise summary (`Changes Made`, `Verification Results`, `Intentionally Untouched`, and **`What to Do Next`**) and pause for explicit user approval.
3. **Pre-Commit Hygiene & Atomic Commit (Upon Approval):**
   - Inspect `git status --short` and `git diff` to confirm zero `.env*` secrets, `SUPABASE_SERVICE_ROLE_KEY`, personal email addresses, or `.next/` / build artifacts are staged.
   - Create clean, atomic Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`) with a clear subject line and short *why* body. Keep documentation/spec updates, refactors, and feature slices in separate commits.
   - Verify `git status --short` is clean before starting the next task or milestone, then confirm the commit hash and state the immediate next step.
4. **Remote & History Safety:** Commit locally once approved; always ask before running `git push`, force-pushing, rebasing shared history, or deleting branches.

### Post-Task & Post-Milestone "What to Do Next" Guidance
Whenever a task or milestone finishes, always include a dedicated **`What to Do Next`** section in your response so the user never has to guess the next action:
- **After a Task Completes:**
  1. **Review & Commit Prompt:** Tell the user to review the summary and reply to approve committing the task (plus any optional manual route/UI check they can try locally).
  2. **Next Queued Task(s):** Name the exact next unblocked task(s) in `tasks/todo.md` — specifying whether 1 sequential task runs next or multiple independent tasks can be assigned in parallel — or note that all tasks in the current milestone are ready for the Milestone Checkpoint.
- **After a Milestone Completes (Checkpoint Reached):**
  1. **Checkpoint Summary & Manual Checks:** State which `Checkpoint` in `tasks/plan.md` / `tasks/todo.md` is complete and list any recommended manual verification steps (e.g., testing 6-digit OTP in Mailpit, checking mobile viewports, or verifying `/admin` preview).
  2. **Commit & Branch Guidance:** Prompt for approval on any remaining milestone commits (and ask if the user wants to `git push` the completed milestone).
  3. **Next Milestone Preview:** Identify the next milestone and its opening unblocked task(s) from `tasks/plan.md` so the user can say *"continue to Milestone N"* when ready.

---

## 6. Boundaries

### Always Do
- Validate every Server Action and API payload with `zod` and verify `supabase.auth.getUser()` on the server.
- Enforce task/sub-task dependency order and disjoint file ownership whenever orchestrating subagents.
- After every completed task or milestone, explicitly tell the user **what to do next** (approval/commit action, optional manual checks, and the next unblocked task(s) or milestone).
- Keep `tasks/plan.md` and `tasks/todo.md` accurate as tasks and checkpoints complete.
- Purge dynamic `CacheStorage`, `IndexedDB`, and user-scoped `localStorage` on Sign Out or user-ID change.
- Strip EXIF/GPS metadata and normalize uploaded portraits via `sharp` into immutable `<uuid>.jpg` files.

### Ask First
- Changing PostgreSQL schema, RLS policies, or adding/removing npm dependencies or paid external services.
- Pushing commits to remote branches or changing deployment/DNS configuration.
- Adding user-to-user interaction, push/email notifications, or AI-generated content features.

### Never Do
- Commit `.env*` secrets, `SUPABASE_SERVICE_ROLE_KEY`, or personal email addresses (keep `INITIAL_ADMIN_EMAILS` strictly in untracked `.env.local` / Vercel env vars).
- Call `supabase.auth.getSession()` for server-side authorization checks.
- Hotlink external Wikimedia Commons URLs in production saint records.
- Modify or delete files inside `prototype/`.
- Relax or skip failing tests or RLS assertions to pass verification.
