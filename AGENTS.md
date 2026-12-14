# SAINTLY — Project Agent Guidelines

## 1. Project Context & Canonical Sources of Truth

- **Intent:** `docs/intent/saintly.md` — confirmed product goals, target audience, and non-goals.
- **Technical Spec:** `docs/spec/saintly-v1.md` — authoritative design tokens, routes, PostgreSQL schema/RLS, PWA rules, and security invariants.
- **Execution Tracking:** `tasks/plan.md` and `tasks/todo.md` — ordered milestones, vertical slices, and checkpoints.
- **Session Handoff:** `handoff.md` — live session-continuity brief recording required pre-reading, current git/review state, and exact next work so a fresh agent session can resume seamlessly after a break.
- **Paused / Ignored Workflows:** `.agents/skills/add-saint/SKILL.md` and `tasks/saints-calendar.md` are **on hold** until reworked — all agents must ignore them unless explicitly instructed otherwise.
- **Archived Prototype:** `prototype/` — read-only reference for copy, tone, and seed content; never modify files inside `prototype/`.

**Context discipline:** When starting or resuming via `handoff.md`, read `AGENTS.md`, `tasks/plan.md`, and `tasks/todo.md` first, then load only the specific section(s) of `docs/spec/saintly-v1.md` and the 1–3 existing pattern files in `src/` listed for the active task. If code and spec ever conflict, stop and surface the conflict to the user rather than guessing.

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

## 4. Multi-Agent Orchestration & Task Assignment (`/swarm`)

When executing work tracked in `tasks/plan.md` and `tasks/todo.md`, use **`/swarm`** as the standard multi-agent execution workflow (activated when the user invokes `/swarm` or a swarm session is active; never start a swarm unprompted — fall back to `invoke_subagent` only when running outside `/swarm`). The primary agent acts as the **Swarm Coordinator** — evaluating dependencies and file scopes, naming the swarm, spawning dedicated swarm workers on the shared message board, landing/merging their changes into the coordinator working copy, running full verification, and managing user review gates.

### Assignment, Workspace & Concurrency Rules
1. **Default — 1 Swarm Worker per Task:** Spawn **1 dedicated worker per task** (`swarm` `action: "add"`) with a self-contained public brief stating acceptance criteria, relevant `docs/spec/saintly-v1.md` references, explicit file ownership, and what done looks like.
2. **Workspace Isolation (`share` vs `inherit`):**
   - Give concurrent authors editing or building at the same time `workspace: "share"` so each worker operates in its own working copy of the repository without clobbering sibling edits.
   - Keep read-only researchers and verifiers on the default `workspace: "inherit"`.
   - Always land/merge each worker's verified edits into the coordinator's working copy **before** retiring finished workers with `swarm` `action: "kill"` (killing a worker permanently deletes its `share`/`branch` workspace).
3. **Intra-Task Parallelism (Multiple Workers Within 1 Task):**
   - **Independent sub-tasks -> Parallel `/swarm` workers:** When a single task decomposes into independent sub-tasks that touch strictly disjoint files and do not depend on each other's outputs, spawn **multiple `/swarm` workers in parallel** (`workspace: "share"`, 1 worker per independent sub-task) and integrate their results centrally.
   - **Sequential sub-tasks exception -> Single worker only:** If a task's sub-tasks have sequential dependencies — where the first sub-task must finish before the next sub-task can proceed (for example, scaffolding config, schemas, or shared types before later sub-tasks consume them, or sub-tasks touching the same file) — **assign only 1 worker** to complete all sub-tasks of that task in order.
4. **Inter-Task Scheduling (Across Tasks):**
   - **Dependent tasks -> Block until prerequisite completes:** Check `Dependencies` in `tasks/todo.md`, the Dependency Graph in `tasks/plan.md`, and `Files likely touched` before spawning. If **Task 2 depends on Task 1** (or touches overlapping files), **Task 2 must NOT be started or assigned** until Task 1 is finished and verified.
   - **Independent tasks -> Spawn `/swarm` workers concurrently:** Otherwise, if **Task 1 and Task 2 can be done at the same time** (all upstream prerequisites for both are satisfied, neither depends on the other, and their file sets are disjoint), **spawn 1 `/swarm` worker for Task 1 and 1 `/swarm` worker for Task 2 concurrently** (`workspace: "share"`).

```text
Within 1 Task:
  Sub-task 1a ──► Sub-task 1b (sequential)  =>  1 Worker only (runs 1a then 1b)
  Sub-task 1a ║ Sub-task 1b   (independent) =>  Parallel /swarm workers (workspace: "share")

Across Tasks:
  Task 1 ──► Task 2 (Task 2 depends on Task 1) =>  Run Task 1 only; hold Task 2 until Task 1 completes
  Task 1  ║  Task 2 (independent & disjoint)   =>  Spawn /swarm worker for Task 1 + worker for Task 2 concurrently
```

### File Ownership & Central Integration
- **Disjoint write scopes:** Never assign two concurrent workers to modify the same file. Reserve shared tracking and root config files (`tasks/plan.md`, `tasks/todo.md`, `handoff.md`, `package.json`, `tsconfig.json`) for central updates by the coordinator after workers finish and their changes are merged.
- **Coordinator verification gate:** Workers run targeted checks on their slice and report back on the board; after merging, the coordinator runs the full verification suite (Section 2), updates `tasks/plan.md`, `tasks/todo.md`, and `handoff.md`, retires finished workers, and presents a concise review summary per Section 5.

---

## 5. Version Control, Review-Gate Commit & Session Handoff Protocol

**Mandatory rule:** Every reviewed and user-approved update MUST be committed to Git immediately upon approval, before starting the next task or milestone. Never accumulate multiple unreviewed milestones uncommitted, and never commit unapproved work without user confirmation.

**Session continuity via `handoff.md` (no chat "What to Do Next" prompts):** Do **not** tell the user what to do next in chat responses. Instead, write and maintain root `handoff.md` so that if the user stops and continues hours later, a fresh agent can read `handoff.md` and immediately know what documentation to read first, where work stands, and what to build next.

**Audience Split — Technical Docs vs. Plain-English Chat:**
- **Files & Repo Docs (Fully Technical for Coders/Agents):** Keep `handoff.md`, `tasks/plan.md`, `tasks/todo.md`, `docs/spec/**`, commit messages, and code/PR notes fully technical with exact file paths, line ranges, symbol names, diffs, and exact verification commands.
- **Chat Replies to the User (Clear, Natural, Plain-English IT Terms):** Present summaries, review gates, trade-offs, and test outcomes in chat using clear, natural, plain-English IT terms (what changed in the app, why it matters, and what passed) instead of walls of file paths, code identifiers, or raw CLI dumps — unless the user explicitly asks for technical detail.

Follow this 4-step lifecycle for every task/milestone:
1. **Implement, Verify & Write `handoff.md`:** Complete the scoped task (or concurrent batch of independent tasks within the active milestone) -> run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` (plus Supabase/RLS/E2E checks when applicable) -> update `tasks/plan.md`, `tasks/todo.md`, and `handoff.md` (marking `Review / Git State` as pending user review & commit).
2. **Present Concise Review Summary (Plain-English IT Terms):** Share a brief, natural summary in plain-English IT terms (`What Changed`, `Verification Results`, `Untouched`, confirmation that `handoff.md` is updated with full technical notes, and a one-line prompt to approve committing) and pause for explicit user approval. Do not output next-step roadmaps or walls of file paths/symbol dumps in chat unless asked.
3. **Pre-Commit Hygiene & Atomic Commit (Upon Approval):**
   - Inspect `git status --short` and `git diff` to confirm zero `.env*` secrets, `SUPABASE_SERVICE_ROLE_KEY`, personal email addresses, or `.next/` / build artifacts are staged.
   - Create clean, atomic Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`) with a clear subject line and short *why* body. Commit feature/code slices separately from tracking files; in the tracking commit (`tasks/plan.md`, `tasks/todo.md`, `handoff.md`), update `handoff.md` so `Review / Git State` records the feature commit hash and clean working tree.
   - Verify `git status --short` is clean before starting the next task or milestone, and confirm the commit hash(es) concisely.
4. **Remote & History Safety:** Commit locally once approved; always ask before running `git push`, force-pushing, rebasing shared history, or deleting branches.

### Mandatory `handoff.md` Structure
Whenever updating root `handoff.md` (after a task completes, at a milestone checkpoint, or upon commit), overwrite it cleanly with current facts (never append stale history) using these exact sections:
1. **Read First (Required Documentation Before Any Work):**
   - Explicitly instruct the resuming agent to read, in order, before making any edits:
     1. `AGENTS.md` — coding conventions, security invariants, `/swarm` concurrency rules, verification commands, and commit/handoff protocol.
     2. `tasks/plan.md` and `tasks/todo.md` — milestone dependency graph, checkpoints, and task acceptance criteria.
     3. Exact relevant section(s) of `docs/spec/saintly-v1.md` (by section number and heading, plus `docs/intent/saintly.md` if product scope applies) for the queued task(s).
     4. Exact existing pattern files in `src/` (1–3 paths) to mirror established conventions.
2. **Current Project & Review/Git State:**
   - Active milestone, completed tasks/checkpoints so far, latest commit hash(es), and whether the working tree is `Committed & clean — ready for next task` or `Pending user review & commit` (listing uncommitted files so a resumed session never commits unapproved work without user confirmation or loses track of pending review).
3. **Where & What to Work On Next:**
   - **Pending Review Action (if uncommitted):** Note any uncommitted changes awaiting user approval before new task execution begins.
   - **Next Unblocked Task(s) or Milestone Checkpoint:** Name the exact next task ID(s) and title(s) in `tasks/todo.md` (or the active Milestone Checkpoint, any manual browser/Mailpit checks, and the opening task(s) of the next milestone).
   - **Orchestration & Disjoint File Ownership Plan:** Specify whether 1 sequential worker or multiple parallel `/swarm` workers (`workspace: "share"`) apply per Section 4, list exact files to create/modify per worker, and call out shared modules that must stay disjoint or be integrated centrally by the coordinator.
   - **Key Acceptance Criteria, Verification & Watchouts:** Highlight critical invariants, required verification commands (including local Supabase/Docker needs), and codebase details to reuse.

---

## 6. Boundaries

### Always Do
- Validate every Server Action and API payload with `zod` and verify `supabase.auth.getUser()` on the server.
- Enforce task/sub-task dependency order and disjoint file ownership whenever coordinating `/swarm` workers or subagents.
- Maintain root `handoff.md` after every task, milestone checkpoint, and commit (always starting with mandatory "Read First" documentation links including `AGENTS.md`) instead of telling the user what to do next in chat.
- Keep repo files (`handoff.md`, `tasks/*`, `docs/*`) fully technical for engineers/agents while writing chat responses in clear, natural, plain-English IT terms unless asked for raw technical detail.
- Keep `tasks/plan.md`, `tasks/todo.md`, and `handoff.md` accurate as tasks and checkpoints complete.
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
