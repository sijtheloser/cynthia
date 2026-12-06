# SAINTLY — Stage 2 Production Deployment & Operations Runbook

This runbook provides a step-by-step, zero-guesswork procedure for launching **SAINTLY** to a custom domain for family, relatives, and the curator admin (`/admin`), transitioning from Stage 1 local development (`localhost` + Mailpit) to Stage 2 production.

> **Secret & Privacy Hygiene Rule:** Never commit `.env*` files, `SUPABASE_SERVICE_ROLE_KEY`, `TURNSTILE_SECRET_KEY`, Resend API keys, or personal email addresses (`INITIAL_ADMIN_EMAILS`) into Git. All production secrets live exclusively in Vercel Environment Variables, Supabase Dashboard settings, and untracked local shells.

---

## Overview & Stage 2 Architecture Topology

SAINTLY runs on four managed services wired in strict order so TLS certificates, email deliverability, bot protection, and Content Security Policy (CSP) origins align on the first deploy:

```text
Family Browser / iOS PWA / WhatsApp Crawler
        │
        ▼
Cloudflare Registrar & DNS (<domain>, www.<domain>)
  ├── DNS A / CNAME (grey cloud, DNS-only) ──► Vercel Production (Next.js App Router + Serwist PWA)
  ├── Cloudflare Turnstile (Managed widget) ──► Verified by Vercel server actions (`siteverify`) + Supabase Auth (`auth.captcha`)
  └── MX / SPF / DKIM / DMARC (mail.<domain>) ──► Resend SMTP ──► Family Primary Inboxes (6-digit verification & reset codes)
                                                                          │
Vercel Production ◄───────────────────────────────────────────────────────┘
  └── Supabase Pro (Postgres + RLS + Email/Password Auth + Storage `saint-portraits` CDN)
```

### Prerequisites Checklist

- Git repository pushed to your private GitHub/GitLab/Bitbucket remote (clean `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`).
- Accounts ready on **Cloudflare**, **Resend** (Free for small tests; Pro `$20/mo` recommended for 100–500 simultaneous launch-day sign-ups), **Supabase** (Pro plan, `$25/mo`), and **Vercel**.
- Node.js 20+ and Supabase CLI (`npx supabase --version`) installed locally for one-time schema push and catalog seeding.

---

## Step 1: Domain Registration & Cloudflare DNS Baseline

1. **Register the domain on Cloudflare Registrar** (recommended `.com` or `.app`, e.g. `mysaintly.com`, `saintlyapp.com`, or `besaintly.app`). Keeping Registrar, DNS, and Turnstile inside one Cloudflare dashboard avoids split-zone drift.
2. **Add baseline web DNS records in Cloudflare DNS -> Records** before connecting the domain in Vercel:

| Type | Name | Content / Target | Proxy Status | TTL |
| --- | --- | --- | --- | --- |
| `A` | `@` | `76.76.21.21` | **DNS only** (grey cloud) | Auto |
| `CNAME` | `www` | `cname.vercel-dns.com` | **DNS only** (grey cloud) | Auto |

3. **Keep Proxy Status set to DNS only (grey cloud)** during Vercel domain verification and TLS certificate issuance (and keep `www` redirecting to `https://<domain>` inside Vercel Domains settings so canonical links, `NEXT_PUBLIC_APP_URL`, OAuth origins, and WhatsApp OG URLs stay consistent).

---

## Step 2: Cloudflare Turnstile Production Widget

SAINTLY enforces Cloudflare Turnstile on registration email verification, password login email checks, and password recovery (`src/components/auth/*` -> server-side Cloudflare `siteverify` + Supabase `auth.captcha`) so bots cannot enumerate accounts or abuse `/auth/v1/otp`.

1. In the **Cloudflare Dashboard**, navigate to **Turnstile -> Add Widget**.
2. Configure the widget:
   - **Widget name:** `SAINTLY Production`
   - **Hostnames:** Add `<domain>` and `www.<domain>` (optionally add your `*.vercel.app` preview domain if you also test auth on preview deployments).
   - **Widget Mode:** **Managed** (invisible for normal human sessions, interactive fallback only when risk signals trigger).
3. Save and copy both generated keys to a secure password manager:
   - **Site Key** -> used in Vercel as `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (replaces local dummy key `1x00000000000000000000AA`).
   - **Secret Key** -> used in **both** Vercel (`TURNSTILE_SECRET_KEY`, server-only) and Supabase Auth Attack Protection (replaces local dummy key `1x0000000000000000000000000000000AA`).

---

## Step 3: Resend Custom Subdomain (`mail.<domain>`) & Email Authentication (SPF, DKIM, DMARC)

Sending OTP emails from a dedicated subdomain (`mail.<domain>`) isolates transactional reputation and avoids conflicting with root-domain mailboxes if you later add personal email on `<domain>`.

1. In **Resend -> Domains -> Add Domain**:
   - Enter `mail.<domain>`.
   - Choose the region closest to your Supabase region (for example, `ap-northeast-1` / `us-east-1` / `eu-west-1`).
2. Add the exact DNS records provided by Resend into **Cloudflare DNS** (all set to **DNS only / grey cloud**):

| Purpose | Type | Name | Content / Value | Priority |
| --- | --- | --- | --- | --- |
| Bounce / Return-Path (`MX`) | `MX` | `send.mail` | `feedback-smtp.<resend-region>.amazonses.com` *(copy exact host from Resend)* | `10` |
| SPF (`TXT`) | `TXT` | `send.mail` | `v=spf1 include:amazonses.com ~all` | — |
| DKIM (`TXT`) | `TXT` | `resend._domainkey.mail` | `p=<exact-public-key-from-Resend>` | — |
| DMARC (`TXT`) | `TXT` | `_dmarc` | `v=DMARC1; p=quarantine; pct=100; adkim=s; aspf=s` | — |

   > If Resend displays `send` instead of `send.mail` or `resend._domainkey` scoped to `mail.<domain>`, enter the exact host label Resend shows so Cloudflare appends `.<domain>` without duplicating the subdomain.
3. Click **Verify DNS Records** in Resend and confirm status reaches **Verified** for SPF and DKIM.
4. Go to **Resend -> API Keys -> Create API Key**:
   - **Name:** `saintly-supabase-smtp`
   - **Permission:** **Sending access** scoped strictly to `mail.<domain>`.
   - Copy the generated `<RESEND_API_KEY>` (starts with `re_...`) for Step 5.

---

## Step 4: Supabase Pro Project, Schema Push & Storage Verification

1. **Create a Supabase Pro project ($25/mo):**
   - Select the **Pro** plan so the 7-day free-tier inactivity auto-pause never interrupts family access and automated daily Postgres backups are active.
   - Choose the region closest to your family readers (e.g. `ap-southeast-1` for Singapore / Southeast Asia).
   - Record your **Project Ref** (`<project-ref>`), **Project URL** (`https://<project-ref>.supabase.co`), **Anon (public) Key**, and **Service Role Key** from **Project Settings -> API**.
2. **Link and push repository migrations** from your local workspace:

```bash
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase db push
```

   This applies all SQL migrations in `supabase/migrations/`:
   - `supabase/migrations/20261125000001_saintly_v1_schema.sql` (core tables, `profiles`, `saints`, `saint_prayers`, `saint_novenas`, `daily_prayers`, `user_favourites`, `user_novena_progress`, triggers, `admin_save_saint`, `get_saint_og_preview`, `get_prayer_og_preview`, RLS policies, and `saint-portraits` bucket)
   - `supabase/migrations/20261127000001_fix_guard_profile_update.sql` (hardened `SECURITY INVOKER` `guard_profile_update()` trigger)
   - `supabase/migrations/20261130000001_auth_names_and_password_state.sql` (`first_name`, `last_name`, `password_configured`, case-insensitive `profiles_email_lower_idx`, and updated profile sync/guard triggers)
   - `supabase/migrations/20261206000001_standalone_novenas_and_optional_portraits.sql` (Milestone 7: optional-portrait publish relaxation on `saints_published_completeness`, `standalone_novenas`, `user_standalone_novena_progress`, InitPlan RLS policies, and `get_standalone_novena_og_preview` RPC)

3. **Verify Storage Bucket & RLS Security in Supabase Studio -> SQL Editor:**

```sql
-- Confirm bucket settings: public = true, 5 MB (5242880 bytes), image/jpeg only
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
where id = 'saint-portraits';

-- Confirm storage.objects policies restrict SELECT/INSERT/DELETE exclusively to authenticated admins
-- (direct CDN GET by immutable <uuid>.jpg still works via public = true without granting anon .list())
select policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
order by policyname;
```

Expected verification:
- `saint-portraits`: `public = true`, `file_size_limit = 5242880`, `allowed_mime_types = {image/jpeg}`.
- Only `portraits_admin_select`, `portraits_admin_insert`, and `portraits_admin_delete` exist for `saint-portraits` (zero `anon` `.list()` policy).

---

## Step 5: Supabase Auth — Custom SMTP, 6-Digit Verification Templates, Rate Limits & Turnstile

### 5.1 Custom SMTP (Resend)

In **Supabase Dashboard -> Project Settings -> Authentication -> SMTP Settings**, enable **Custom SMTP** and enter:

| Field | Value |
| --- | --- |
| **Sender email** | `noreply@mail.<domain>` |
| **Sender name** | `SAINTLY` |
| **Host** | `smtp.resend.com` |
| **Port number** | `465` (SSL) *(or `587` STARTTLS)* |
| **Minimum interval per user** | `30` seconds (matches `supabase/config.toml` `max_frequency = "30s"`) |
| **Username** | `resend` |
| **Password** | `<RESEND_API_KEY>` |

### 5.2 URL Configuration & Rate Limits

In **Authentication -> URL Configuration**:
- **Site URL:** `https://<domain>`
- **Additional Redirect URLs:**
  - `https://<domain>/auth/callback**`

In **Authentication -> Rate Limits**:
- Supabase defaults Custom SMTP to `30` emails/hour. If inviting ~100–500 family/community members at launch, raise **Rate limit for sending emails** (e.g., `1000` / hour) and **Token verifications** (e.g., `1500` / hour) and pair with **Resend Pro** so launch-day sign-ups never hit Resend Free's `100/day` ceiling.

### 5.3 Email Auth & 6-Digit Verification / Reset Templates

In **Authentication -> Providers -> Email**:
- Ensure **Enable Email provider** and **Confirm email** are enabled (keep third-party social providers such as Google disabled — SAINTLY v1 uses Email + Password exclusively).
- Set **Email OTP Length** to **`6`**, **Email OTP Expiration** to **`600`** seconds (10 minutes), and rate limit interval to **`30s`** (matching `supabase/config.toml`).

In **Authentication -> Email Templates**, update **both** the **Confirm signup** and **Magic Link** templates:
- **Subject:** `Your SAINTLY verification code` (or `Your SAINTLY sign-in code` matching `supabase/config.toml`)
- **Body (paste exact HTML from [`supabase/templates/magic_link.html`](../supabase/templates/magic_link.html)):**

```html
<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f5f8fc;font-family:Georgia,serif;color:#0d1e38;">
    <div style="max-width:460px;margin:0 auto;background:#ffffff;border:1px solid #d9e2ef;border-radius:18px;padding:28px;">
      <p style="margin:0 0 8px;font-family:sans-serif;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#8a6314;">
        SAINTLY
      </p>
      <h1 style="margin:0 0 12px;font-size:26px;font-weight:500;color:#0a2a59;">
        Your sign-in code
      </h1>
      <p style="margin:0 0 20px;font-family:sans-serif;font-size:15px;line-height:1.5;color:#2b3f5c;">
        Enter this 6-digit code in SAINTLY to continue:
      </p>
      <div style="margin:0 0 20px;padding:16px;border-radius:12px;background:#f5f8fc;border:1px solid #d9e2ef;text-align:center;font-family:monospace;font-size:32px;font-weight:700;letter-spacing:0.24em;color:#0a2a59;">
        {{ .Token }}
      </div>
      <p style="margin:0;font-family:sans-serif;font-size:13px;line-height:1.5;color:#4e637e;">
        This code expires in 10 minutes. Or, if you requested sign-in directly in Safari or Chrome, you can use
        <a href="{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&amp;type=email" style="color:#0a2a59;font-weight:600;">this direct sign-in link</a>.
      </p>
    </div>
  </body>
</html>
```

> Why both templates? First-time family members verifying their email in `/register` Step 1 receive **Confirm signup**; returning users resetting their password in `/forgot-password` receive **Magic Link**. Pasting the identical `{{ .Token }}` template into both guarantees the 6-digit code always renders cleanly.

### 5.4 Attack Protection (Cloudflare Turnstile)

In **Authentication -> Attack Protection**:
1. Enable **Enable Captcha protection**.
2. Choose **Cloudflare Turnstile**.
3. Paste the production **`TURNSTILE_SECRET_KEY`** created in Step 2 and save.

---

## Step 6: Vercel Production Project & Environment Variables

1. Import the repository into **Vercel** (Framework Preset: **Next.js**, default `npm run build` command — builds the app and Serwist `public/sw.js`).
2. Attach `<domain>` (primary) and `www.<domain>` (redirect to `<domain>`) under **Project Settings -> Domains**, and confirm Vercel issues TLS certificates cleanly.
3. Configure **Project Settings -> Environment Variables** (scope: **Production**):

| Variable | Exposure | Example / Production Value | Purpose |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | Public (Client + Server) | `https://<domain>` | Canonical base URL for Open Graph `og:url`, `og:image`, and metadata links |
| `NEXT_PUBLIC_SUPABASE_URL` | Public (Client + Server) | `https://<project-ref>.supabase.co` | Supabase API/Storage URL; dynamically locked in `next.config.ts` `images.remotePatterns` and CSP |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public (Client + Server) | `eyJ...` (Supabase `anon` key) | Browser & SSR authenticated client (guarded by Postgres RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only Secret** | `eyJ...` (Supabase `service_role` key) | Email-existence lookup on `/login` & `/register`, password finalization, `INITIAL_ADMIN_EMAILS` promotion, and self-service account deletion; **never** expose with `NEXT_PUBLIC_` |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Public (Client + Server) | `0x4AAA...` (Step 2 Site Key) | Renders the Cloudflare Turnstile widget on `/register`, `/login`, and `/forgot-password` |
| `TURNSTILE_SECRET_KEY` | **Server-only Secret** | `0x4AAA...` (Step 2 Secret Key) | Verifies Turnstile tokens server-side (`siteverify`) before email-existence checks on `/register`, `/login`, and `/forgot-password` |
| `INITIAL_ADMIN_EMAILS` | **Server-only Secret** | `curator@example.com,owner@example.com` | Comma-separated verified emails idempotently promoted to `role = 'admin'` upon registration completion and sign-in |

> **Automatic Security Lock (`next.config.ts`):** At build/runtime, `next.config.ts` automatically parses `NEXT_PUBLIC_SUPABASE_URL` to lock `images.remotePatterns` strictly to `/storage/v1/object/public/saint-portraits/**` and restricts Content-Security-Policy `connect-src`, `img-src`, `script-src`, and `frame-src` to `'self'`, your Supabase origin / `*.supabase.co`, and `https://challenges.cloudflare.com` (with `frame-ancestors 'none'`).
>
> **Never commit secrets or emails:** Keep `.env.local` untracked and never paste real email addresses or keys into `.env.example`, migrations, or documentation.

4. Trigger a clean **Production Redeploy** after adding all environment variables so `NEXT_PUBLIC_*` values are baked into the client bundle and CSP headers.

---

## Step 7: Initial Production Catalog Seed

Run the idempotent catalog seed **once** from an untracked local shell pointed at your production Supabase project:

```bash
# PowerShell (ephemeral process-scoped environment — do not save secrets in git-tracked files)
$env:NEXT_PUBLIC_SUPABASE_URL = "https://<project-ref>.supabase.co"
$env:SUPABASE_SERVICE_ROLE_KEY = "<PRODUCTION_SERVICE_ROLE_KEY>"
npm run seed
```

```bash
# macOS / Linux bash/zsh (ephemeral one-shot invocation)
NEXT_PUBLIC_SUPABASE_URL="https://<project-ref>.supabase.co" \
SUPABASE_SERVICE_ROLE_KEY="<PRODUCTION_SERVICE_ROLE_KEY>" \
npm run seed
```

### What `scripts/seed.ts` Does Against Production

- Reads the 5 bundled public-domain portraits from `scripts/seed-assets/` (`joseph.jpg`, `anthony.jpg`, `padre-pio.jpg`, `therese.jpg`, `francis.jpg`), normalizes them via `sharp` into baseline JPEGs, and uploads them to `saint-portraits` under immutable `<uuid>.jpg` keys (`00000000-0000-4000-8000-000000000001.jpg` through `...000005.jpg`).
- Upserts the **5 starter saints** (`joseph`, `anthony`, `padre-pio`, `therese`, `francis`) with their prayers and 9-day novenas, **~24 verified public-domain daily & common prayers** across `morning`, `evening`, `devotion`, and `common`, **5 core standalone 9-day novenas** (*Sacred Heart of Jesus*, *Holy Spirit*, *Divine Mercy*, *Novena of Surrender*, *Our Lady of Perpetual Help*), and curated saint prayers/novenas (merging without wiping user novena progress).
- **Automatically skips local demo accounts:** `scripts/seed.ts` checks `isLocalSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL)`. Because production is non-localhost, it **will NOT create** `admin@saintly.app` or `reader@saintly.app`.

### Optional Step 7b — Full 365-Day Liturgical Saints Import (`npm run import:saints`)

To populate the full liturgical-year saints catalog from `mycatholic.life` (keeping verbatim third-party text out of Git with `source_url` attribution and `sharp`-normalized portraits or Marian monogram fallback), run a dry run first with ephemeral shell credentials before importing:

```bash
# Dry-run 5 saints first to verify parsing and connectivity
npm run import:saints -- --dry-run --limit=5

# Populate production with polite throttling (or pass --month=1..12 / --from-file=<path.json>)
npm run import:saints -- --status=published --delay-ms=750
```

Clear the shell variables (`Remove-Item Env:SUPABASE_SERVICE_ROLE_KEY` in PowerShell or close the terminal) immediately after seeding/importing completes.

---

## Step 8: Aunt Curator Onboarding Guide

Follow this walkthrough to onboard your aunt (or any additional family curator) without running manual SQL:

1. **Grant Curator Access via Vercel Environment Variables:**
   - Open **Vercel -> Project Settings -> Environment Variables -> `INITIAL_ADMIN_EMAILS`**.
   - Add your aunt's email address (comma-separated if multiple admins, case-insensitive) and **Redeploy** Production so server routes load the updated list.
2. **First Registration (Automatic Admin Promotion):**
   - Ask your aunt to visit `https://<domain>` on her laptop, iPad, or phone and tap **Create Account** (`/register`).
   - She completes the standard 3-step registration: **(1)** enters her First Name, Last Name, and Email, **(2)** enters the 6-digit verification code from her inbox, and **(3)** sets her password using the live 4-rule checklist.
   - As soon as Step 3 finishes (and on any subsequent `/login`), `completeRegistrationAction` / `loginWithPasswordAction` automatically and idempotently promotes her verified `profiles.role` from `'user'` to `'admin'`.
3. **Open the Curator Workspace:**
   - Tap the top-right **Account initials badge** (`/account`) -> tap **Open Curator Admin** -> opens `/admin`.
4. **Curate & Review Seeded Prototype Content First:**
   - Per [`prototype/README.md`](../prototype/README.md), the 5 starter saints' biographies and daily novena reflections were drafted for the prototype and should be reviewed/edited by your aunt in `/admin/saints` before inviting the wider family list (prayers marked *Traditional* are long-standing texts).
5. **Adding or Editing a Saint (`/admin/saints/new` or `/admin/saints/[id]`):**
   - **Portrait upload:** Upload any `JPEG`, `PNG`, `WebP`, or iPhone `HEIC/HEIF` photo (up to `15 MB`). The server automatically strips EXIF/GPS metadata, normalizes it to an immutable `<uuid>.jpg`, and extracts dark-clamped hero tints (`<= 0.18` relative luminance).
   - **Focal framing:** Tap directly on the saint's face in **`FocalPointPicker`** so the portrait crops naturally on phones without clipping heads.
   - **Save Draft anytime:** Tap **Save Draft** while still gathering text or portraits — drafts remain completely invisible to family readers and link-preview crawlers.
   - **Check Mobile Preview:** On desktop (`>= 960px`), review the live **`390px` Mobile Preview** beside the form; on phone/iPad portrait (`< 960px`), switch using the sticky **`Edit | Live Preview`** toggle at the top of the editor.
   - **Publish:** Once Name, Feast Day, Background (`>= 20` characters), and at least 1 Life paragraph are filled in (Portrait is recommended but optional — omitting it renders the Marian monogram hero cleanly; Prayers & 9-Day Novena are optional), tap **Publish**. Note that a saint's URL slug locks after first publish so previously shared WhatsApp links never break; you can **Unpublish** back to Draft anytime without losing the slug or original publish date.
6. **Managing Standalone 9-Day Novenas (`/admin/novenas`):**
   - Open **Novenas** in the `/admin` bar to add, edit, live-preview, publish, or unpublish general devotion novenas (such as *Sacred Heart of Jesus*, *Holy Spirit*, *Divine Mercy*, *Novena of Surrender*, or *Our Lady of Perpetual Help*) using the same responsive Split / `Edit | Live Preview` workflow and published slug lock.

---

## Step 9: Post-Deploy Launch Readiness Smoke & Operations Checklist

Verify every item below before sharing `https://<domain>` with the family group chat:

### 1. Unauthenticated WhatsApp Preview & Sign-In Gate Security
- [ ] Run an unauthenticated request against a published saint page and confirm **HTTP `200`** (never `307`), `X-Saintly-Auth: gate`, `Cache-Control: private, no-store`, valid `<meta property="og:image" content="https://<domain>/api/og/saint/francis">`, and **zero** biography/prayer body text in the HTML:
  ```bash
  curl -i -s "https://<domain>/saints/francis" | head -n 40
  ```
- [ ] Confirm `/api/og/saint/francis` returns `Content-Type: image/jpeg` and `Content-Length` strictly **`< 200000` bytes** (`< 200 KB` so WhatsApp never drops the card):
  ```bash
  curl -I -s "https://<domain>/api/og/saint/francis"
  ```
- [ ] Confirm `/api/og/saint/francis?format=card` returns **HTTP `401`** when unauthenticated, and returns a `1080x1350` PNG Quote Card when signed in.
- [ ] Paste `https://<domain>/saints/francis` into a private WhatsApp chat to yourself and confirm the portrait, title, feast day, and teaser render cleanly.

### 2. Landing Page, 3-Step Registration, Existence-Aware Login & Password Recovery
- [ ] Visit `https://<domain>` signed out and confirm the responsive Marian overview **Landing Page** renders cleanly with **Create Account** (`/register`) and **Sign In** (`/login`) CTAs.
- [ ] Complete `/register` to at least one Gmail inbox and one iCloud/Outlook inbox: confirm the 6-digit verification email arrives from `SAINTLY <noreply@mail.<domain>>` in the **Primary** inbox (not Spam), Step 3 live password checklist validates properly, and `/` greets `"Good morning, [FirstName]"` with the user's initials badge.
- [ ] Sign out, test `/login` with an **unregistered email**, and verify it prompts to create an account and pre-fills `/register?email=...`; then test `/login` with a wrong password and a valid password.
- [ ] Test **Forgot password?** (`/forgot-password`) via 6-digit email code and **Change Password** on `/account`.
- [ ] Confirm `/admin` redirects a non-admin family account back to `/` and that regular accounts cannot see Draft saints.

### 3. iOS Home Screen PWA, Offline Church Reading & Sign-Out Purge
- [ ] On an iPhone in Safari, open `https://<domain>`, sign in, tap **Share -> Add to Home Screen**, launch the standalone icon, and verify the status bar matches Light (`#f5f8fc`) / Dark (`#081830`) theme without a white flash.
- [ ] Browse Today, a Saint story, and a Novena while online, then enable **Airplane Mode**:
  - Verify cached saints, prayers, bundled `EB Garamond`, and portraits load cleanly offline.
  - Toggle a Novena day offline, confirm the *"Saved offline — will sync when connected."* feedback appears, disable Airplane Mode, and confirm the toggle syncs automatically to Postgres.
- [ ] Tap **Account -> Sign Out**:
  - Verify DevTools -> Application confirms `saintly-pages-html*`, `saintly-pages-rsc*`, `IndexedDB` (`saintly-offline`), and `saintly:*` `localStorage` keys are completely purged and navigating back while offline shows `/offline` or the Sign-In Gate with zero private novena intentions exposed.

### 4. Ongoing Production Operations & Backups
- [ ] In **Supabase Dashboard -> Database -> Backups**, confirm **Daily Backups** are active on the Pro plan (optional: enable Point-in-Time Recovery if your catalog grows large).
- [ ] In **Resend -> Logs / Metrics**, confirm zero SPF/DKIM/DMARC alignment warnings after the first wave of family sign-ins.
- [ ] In **Cloudflare -> Turnstile -> Analytics**, confirm human solve rates remain healthy with no unexpected domain mismatch blocks.
- [ ] When rotating or adding future curators, update `INITIAL_ADMIN_EMAILS` in Vercel (and demote removed admins explicitly in Supabase Studio `public.profiles` via `service_role`/SQL if revoking an existing admin).
