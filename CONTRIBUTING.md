# Contributing & Release Workflow

SAINTLY uses a two-branch release flow so every feature, schema migration, or catalog update is verified on **Staging** before reaching **Production**:

- **`staging`** -> deploys to **`https://saintlyhub-staging.vercel.app`** (isolated Staging Supabase project, `X-Robots-Tag: noindex, nofollow`)
- **`main`** -> deploys to **`https://saintlyhub.vercel.app`** (Production Supabase project)

## 1. Coding New Features (From Your Dev Folder -> Staging -> Production)

1. Develop and test locally against local Docker Supabase (`npm run dev`, `npm run typecheck`, `npm run lint`, `npm test`).
2. From your dev workspace (`C:\Users\Kento\Downloads\cynthia`), export clean production files into `saintly-clean`:
   ```powershell
   npm run export:staging
   ```
   *(Use `--dry-run` first to preview copied files. Internal folders like `docs/`, `tasks/`, `handoff.md`, `prototype/`, `.env*`, and `imports/*` are never exported.)*
3. In `saintly-clean`, review the diff on the `staging` branch (or a `feat/<name>` branch off `staging`), commit under your personal GitHub account (`sijtheloser`), and push:
   ```powershell
   git checkout staging
   git pull origin staging
   git status
   git add -A
   git commit -m "feat: <short description>"
   git push origin staging
   ```
4. Wait for GitHub Actions **CI** (`verify` + `deploy-staging`) to pass, then test live on **`https://saintlyhub-staging.vercel.app`**.
5. Once verified, open a **Pull Request** on GitHub from **`staging` -> `main`**, review, and merge to update **`https://saintlyhub.vercel.app`**.

## 2. Database Migrations (When Adding New SQL Files)

Always apply migrations in order before code that depends on them:
1. Test locally (`npx supabase db push --local` / `npm run test:rls`).
2. Push to **Staging Supabase** (`npx supabase link --project-ref <STAGING_REF> && npx supabase db push`) and verify on `https://saintlyhub-staging.vercel.app`.
3. Push to **Production Supabase** (`mjfzzvrhkdnnpoeocksx`) right before merging `staging` -> `main`.

## 3. Adding New Saints, Prayers & Portraits

- **Option A (Web CMS):** Add saints as **Draft** in `/admin`, check Live Preview, then click **Publish**.
- **Option B (Bulk Local -> Staging -> Production Sync):**
  1. Add/import saints and portraits into local Docker Supabase (`127.0.0.1:54321`).
  2. Sync to **Staging Supabase** first and verify on `https://saintlyhub-staging.vercel.app`:
     ```powershell
     $env:NEXT_PUBLIC_SUPABASE_URL = "https://<STAGING_REF>.supabase.co"
     $env:SUPABASE_SERVICE_ROLE_KEY = "<STAGING_SERVICE_ROLE_KEY>"
     npm run sync:catalog
     Remove-Item Env:SUPABASE_SERVICE_ROLE_KEY
     ```
  3. Once verified on Staging, run the exact same command pointed at Production (`https://mjfzzvrhkdnnpoeocksx.supabase.co`).
