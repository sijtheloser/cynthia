# Spec: SAINTLY v1

Confirmed intent: [docs/intent/saintly.md](../intent/saintly.md)

---

## 1. Objective & Surfaced Assumptions

**SAINTLY** is a mobile-first Catholic devotional Progressive Web App (PWA) built to replace the static 5-saint prototype (`index.html`, `js/app.js`, `js/data.js`, `css/styles.css`). It serves ~100–500 family members, relatives, friends, and community readers with a welcoming overview **Landing Page**, verified **Email + Password** accounts with **First & Last Name** personalization, and four core pillars — **Saint of the Day**, **Daily Prayers**, **Saints Library**, and **Novenas & Devotions** — while giving the user's aunt a forgiving `/admin` CMS to curate and publish saints, prayers, and novenas independently.

### Surfaced Assumptions

1. **Web PWA only:** Distributed via URL and mobile "Add to Home Screen"; no native App Store / Play Store binaries in v1.
2. **Modern browsers:** Targets evergreen Chrome, Edge, Firefox, Android Chrome, and iOS Safari 16+ (no legacy IE11 support).
3. **Custom domain before family launch:** Stage 1 builds on `localhost` (with Supabase local Mailpit for 6-digit registration/reset email verification testing); Stage 2 wires a custom `.com`/`.app` domain to Vercel + Resend (SPF/DKIM/DMARC) before inviting external family inboxes.
4. **Prototype files preserved until scaffolding:** Existing root prototype files (`index.html`, `css/`, `js/`, `icons/`, `manifest.webmanifest`, `tools/`, `README.md`) remain untouched now and will be moved under `prototype/` at the start of Phase 2 scaffolding.
5. **Local-date Saint of the Day without SSR drift:** A small inline/mount script sets an HttpOnly-readable client cookie `saintly_tz` (valid IANA timezone, e.g. `Asia/Singapore`) and `local_date` fallback so Next.js SSR renders the reader's exact local Saint of the Day, local date, and Morning/Afternoon/Evening Daily Prayer shortcut directly on initial HTML render without UTC hydration mismatches or LCP/CLS layout shifts (defaulting cleanly to `UTC` for unauthenticated link-preview crawlers).

---

## 2. Brand Identity & Design System

### Color Palette (Marian Royal Blue & Heavenly Gold)

Derived directly from the user's palette swatch (`#0a2a59`, `#d6a644`, `#ffffff`, `#8ba9cd`) with WCAG AA contrast verification across both Light Mode and Midnight Navy Dark Mode:

| Token | Light Mode | Dark Mode (Midnight Navy) | Usage & Contrast Note |
| --- | --- | --- | --- |
| `--royal` | `#0a2a59` | `#163b73` | Brand headers, active tab tint (light), hero gradient stops (not used as button fill on `#0f2444` in dark mode) |
| `--action` | `#0a2a59` | `#d6a644` | Primary CTA buttons, active segmented pills, active novena day fill |
| `--action-ink` | `#ffffff` | `#081830` | Text/icons on `--action` (`14.1:1` in light; `9.4:1` in dark) |
| `--action-outline` | `#0a2a59` | `#e5bc62` | Outline buttons, ghost links, rubric text, secondary links (`8.9:1` on `#0f2444`) |
| `--gold` | `#d6a644` | `#d6a644` | Decorative ornaments, icons on `--royal`, dark-mode accents |
| `--gold-ink` | `#8a6314` | `#e5bc62` | **Accessible gold text** on light/dark cards (replaces `#d6a644` on `#ffffff` ~2.26:1 failure) |
| `--gold-ui` | `#9e7118` | `#d6a644` | Non-text UI graphics on light cards (`.progress` bars, novena icons/checkmarks; `>= 3.8:1` on `#ffffff`, WCAG 1.4.11) |
| `--gold-soft` | `rgba(214, 166, 68, 0.15)` | `rgba(214, 166, 68, 0.16)` | Feast chips, completed novena fills, gentle callouts |
| `--soft-blue` | `#8ba9cd` | `#8ba9cd` | Calm secondary accents, pill borders, dark-mode secondary highlights |
| `--bg` | `#f5f8fc` | `#081830` | Page canvas (subtle soft-blue tint so `#ffffff` cards lift cleanly) |
| `--bg-outer` | `#e4ecf6` | `#050f1f` | Outer backdrop outside the centered `480px` reader shell on desktop |
| `--surface` | `#ffffff` | `#0f2444` | Elevated cards, bottom tab bar, sheets |
| `--surface-2` | `#eaf0f8` | `#16305a` | Segmented controls, secondary icon buttons, subtle surface fills |
| `--ink` | `#0d1e38` | `#f4f6fa` | Primary headings and prayer body text |
| `--ink-soft` | `#2b3f5c` | `#d4dfee` | Story prose and secondary body copy |
| `--muted` | `#4e637e` | `#9bb0cc` | Dates, metadata, captions, inactive segmented tabs (`5.4:1` on `#eaf0f8`, fixing `4.48:1`) |
| `--line` | `rgba(10, 42, 89, 0.12)` | `rgba(139, 169, 205, 0.18)` | Hairline borders and list dividers |

### Typography, Theme Sync & Layout Rules

- **Display & Prayer Serif:**
  - `EB Garamond` bundled locally via `next/font/google` so web views render offline with zero Google Fonts network dependency.
  - Static `.ttf` copies of `EB Garamond` (Regular, Medium, Italic) stored under `src/assets/fonts/` for Node `next/og` (`ImageResponse`), which rejects `.woff2`.
- **UI Sans:** System sans stack (`system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`) for crisp legibility at UI sizes.
- **Reader Text Scaling:** 4-step reader scale (`0.9, 1, 1.15, 1.3`) via `--reader-scale`, controlled by `A / A` buttons on prayer/novena views and in `/account`. Applied to **both** prayer/novena text AND saint biography `.prose` paragraphs so older readers get consistent sizing. `profiles.reader_step` is authoritative on login and mirrored to user-scoped `localStorage` (`saintly:${userId}:readerStep`) for instant first paint.
- **Status Bar Theme Sync:** Emit light/dark `<meta name="theme-color">` (`#f5f8fc` light, `#081830` dark) dynamically synced with `profiles.theme_pref` (`system | light | dark`) so mobile status bars never flash white in dark mode.
- **Responsive Shell Split:**
  - **Landing Page (`/` when unauthenticated):** Responsive overview workspace (`max-width: 960px` centered on desktop/tablet with a Marian hero and 2×2 grid of the 4 devotional pillars, stacking cleanly into a single column on mobile).
  - **Reader & Auth (`/*` when authenticated, plus `/login`, `/register`, `/forgot-password`, and shared preview gates):** Single cozy pocket-book column (`max-width: 480px`, centered on viewports `>= 520px` with subtle border/shadow).
  - **Admin (`/admin/*`):** Wide responsive workspace (`max-width: 1120px`) displaying side-by-side Form + `390px` Live Mobile Preview at `>= 960px`, switching cleanly below `960px` to a sticky `Edit | Live Preview` segmented toggle so the aunt can curate on laptop, iPad portrait, or phone.

---

## 3. Information Architecture, Routes & Screen Map

### Primary Reader Tabs (Bottom Tab Bar)

**4 clean, non-overlapping tabs** plus a top-right **Account initials badge** (`/account`, displaying the user's 1–2 character initials from `first_name` + `last_name`, e.g. `"MS"`, falling back to a profile icon when empty, at `>= 44×44px`). Preserve `#fav-badge` on `Favourites`, using responsive compact label/padding rules down to `320px` viewports and iOS Dynamic Type so `"Favourites"` never clips:

| Tab | Route | Purpose & Sections (top to bottom) |
| --- | --- | --- |
| **Today** | `/` | *(Signed out: responsive `960px` **Landing Page** overview of the 4 pillars with **Create Account** `/register` & **Sign In** `/login` CTAs.)*<br>*(Signed in:)*<br>1. Personalized greeting (`"Good morning, [FirstName]"` / `"Good afternoon, [FirstName]"` / `"Good evening, [FirstName]"`, falling back gracefully if blank) + local date + Account initials badge<br>2. **Time-aware Daily Prayer shortcut:** First `published` `daily_prayers` row in active local bucket (`morning` `< 12:00`, `devotion` `12:00–17:59`, `evening` `>= 18:00`) ordered by `sort_order asc, slug asc`, falling back to `common` if bucket is empty (omitted if 0 daily/common prayers exist)<br>3. **Active Novenas strip:** Unified strip merging both active saint-linked novenas and active standalone novenas (`kind: 'saint' | 'standalone'`) when user has `1..8 completed days` OR a non-empty `intention`; shows `Day X of 9`, intention snippet, and 1-tap `Pray Day X` CTA<br>4. **Saint of the Day hero card** (or calm empty state if `0` published saints exist)<br>5. **Co-feast banner** *(conditional)*: Shown right below Hero when 2+ published saints share today's feast date<br>6. **A word for today quote card** *(omitted gracefully if `message_quote` is null)*<br>7. **Quick actions** (`Pray with [ShortName]` and/or `Novena`, rendered individually only when the saint has prayers or a novena)<br>8. **Upcoming feast days:** Next 3–5 upcoming saints (`daysUntilFeast >= 1`, strictly excluding Today's hero saint) |
| **Saints** | `/saints` | **Saints Library:** Sticky opaque search bar matching `name`, `subtitle`, `patron_of`, and feast date formats (`"March 19"`, `"19 March"`, `"Mar 19"`) across the entire catalog + 3-way browse switcher (**By Month** *(default)*: collapsible populated-only month accordions ordered circularly from the current month with only the first populated month expanded showing 12 saints + *"Show all N in [Month]"* and Day 1–31 chronological order; **Upcoming**: ordered by `daysUntilFeast` ascending; **A–Z**: honorific-aware alphabetical sorting preserving *"Our Lady of…"* under `O`, paired with populated-only letter jump pills) + collapsible **Patronage** tray (capped to top 15 with *"Show all patronages"* toggle at `>= 44px` height and active removable filter chips) + 15-item pagination with *"Show more saints"*, URL query state sync (`replaceState` for Back-navigation preservation), and a floating `↑ Top` pill above the tab bar. |
| **Prayers** | `/prayers` | Sticky opaque top switcher (`Daily \| Novenas \| Saint Prayers`, syncing `?tab`, `?cat`, `?kind`, and `?q` via `replaceState`, with a subtle active-novena badge on `Novenas` and floating `↑ Top` pill after `560px` scroll):<br>- **Daily** *(default)*: Instant search + populated-only category pills (`All`, `Morning`, `Evening`, `Devotions`, `Common`) + time-of-day badge (`For this morning` / `For midday` / `For tonight`) + **grouped inset cards** (hairline dividers, omitting redundant `Traditional` eyebrow)<br>- **Novenas**: Instant search + unified Active Novenas at top (with `>= 3:1` `--gold-ui` 9-day progress bars) + **General Devotion Novenas** grouped inset card + **Saint Novenas** (Today's Saint -> in-progress -> honorific-free A–Z, paginated at `12` with *"Show more novenas"*); 9-segment progress strips render **only when `completedCount > 0`** while keeping active novenas visible in the lower catalog list<br>- **Saint Prayers**: Today's Saint first -> honorific-free A–Z, instant search + prayer type pills (`All`, `Written by Saints`, `Roman Missal`, `Intercessions`), paginated at `15` saint groups with *"Show more saints"*, and hairline-divided inset prayers inside each expanded saint (auto-expanding on search or type filter) |
| **Favourites** | `/favourites` | Synced saved saints with feast countdown, teaser (or `background` excerpt fallback), quick `Read story` link, conditional `Pray` link (omitted if saint has no prayers/novena), and empty state linking to Today's saint. |

### Detail, Reader, Auth & Sharing Routes

| Route | Tabbar? | Behavior |
| --- | --- | --- |
| `/saints/[slug]` | Visible | Saint Hero (Back, Share / conditional Quote Card, Heart toggle), Facts (`Feast day`, optional `Lived`, optional `Honours`, optional `Patron of` — hiding null rows), segmented `Story \| Prayers & Novenas` switch (tab & `after-read` CTA omitted if saint has 0 prayers and no novena). |
| `/saints/[slug]/prayers` | Visible | Same saint header with `Prayers & Novenas` selected; independently hides `Prayers` or `Novena` subsection if empty. |
| `/saints/[slug]/prayers/[prayerSlug]` | Hidden | Focused prayer reader (`A / A` size controls, `(parenthetical)` rubric styling only, optional note, link to novena if present). |
| `/saints/[slug]/novena` | Hidden | Responsive **`5 + 4` (or `3×3` `< 360px`) grid of `>= 44×44px` circular day buttons**, completion banner, optional **Private Intention** input, daily theme + reflection, opening/closing prayers, `I prayed day X`, `Reset days` (resets `completed_days` to `false[9]` while keeping `intention`), and `Remove novena` (deletes `user_novena_progress` row). |
| `/prayers/[slug]` | Hidden | Focused reader for Daily Prayers (`morning`, `evening`, `devotion`, `common`). |
| `/prayers/novenas/[slug]` | Hidden | Distraction-free 9-day tracker for published `standalone_novenas`, reusing `NovenaTracker` (`5 + 4` / `3×3` `>= 44×44px` circular day buttons, private intention, `Reset days` vs `Remove novena`), enforcing HTTP `200` OG metadata (`get_standalone_novena_og_preview`) + `SignInGate` when unauthenticated. |
| `/account` | Hidden | User full name (`first_name` + `last_name`) and email, editable **First Name & Last Name** form, collapsible **Change Password** card (verifies current password -> sets new password using the 4-rule checklist), theme selector (`System \| Light \| Dark`), default reader text size, `Sign Out` (triggers full offline cache/storage purge), `Delete My Account & Data` (server-side deletion via service role + sign out), and `"Open Curator Admin"` button visible *only* when `role === 'admin'`. |
| `/register` | Hidden | **3-step guided registration** (Email + Password exclusively; no social OAuth):<br>- **Step 1 (Name & Email):** `First Name` (`1..60`), `Last Name` (`1..60`), `Email` (pre-filled from `?email=`), and Cloudflare Turnstile. Checks `profiles` by `lower(email)` via server-only `service_role` after Turnstile `siteverify`: if `password_configured = true`, prompts the user to Sign In with a 1-tap link to `/login?email=...&next=...`; otherwise sends a **6-digit verification code** (`signInWithOtp` with `shouldCreateUser: true`, `captchaToken`, and `first_name`/`last_name` metadata) to confirm the email is valid and working.<br>- **Step 2 (Verify Email Code):** In-screen 6-digit code input (`verifyOtp({ email, token, type: 'email' })`) with Resend (30s cooldown) and Edit email/name controls.<br>- **Step 3 (Setup Password):** `Password` + `Confirm Password` with Show/Hide toggle and live 4-rule checklist (**8+ characters, 1 uppercase letter, 1 lowercase letter, 1 number**, plus **Passwords match**). Server action sets password via `service_role`, saves `first_name`, `last_name`, `display_name`, and `password_configured = true`, runs idempotent `INITIAL_ADMIN_EMAILS` admin promotion, and redirects to `safeNextPath`. |
| `/login` | Hidden | **Existence-aware Email + Password login** (no Google OAuth):<br>- Inputs for `Email` (username, pre-filled from `?email=`), `Password` (with Show/Hide toggle), Cloudflare Turnstile, and `"Forgot password?"` link (`/forgot-password?email=...&next=...`).<br>- Server action verifies Turnstile via Cloudflare `siteverify` first, then checks `profiles` by `lower(email)`:<br>  - **Email not found:** Prompts user to create an account first with a 1-tap link to `/register?email=<email>&next=<safeNext>`.<br>  - **Email exists, setup incomplete (`!password_configured` or unconfirmed):** Prompts user to finish setting up their account on `/register?email=<email>&next=<safeNext>`.<br>  - **Email confirmed & configured:** Verifies password via `signInWithPassword`, runs idempotent `INITIAL_ADMIN_EMAILS` admin promotion, and redirects to `safeNextPath` (or shows `"Incorrect password. Please try again or reset your password."`). |
| `/forgot-password` | Hidden | **3-step in-screen password reset:** (1) Enter `Email` (+ Turnstile; hints `/register` if email doesn't exist) -> sends 6-digit reset code (`signInWithOtp` with `shouldCreateUser: false`), (2) verify 6-digit code in-screen, (3) set new password with the exact same live 4-rule checklist + Confirm Password match and sign straight in. |
| `/auth/callback` | Hidden | Supports direct email `token_hash` verification fallback from email clients, runs idempotent server-only `INITIAL_ADMIN_EMAILS` promotion check, and redirects to validated `safeNextPath` (routes users with `!password_configured` to `/register` Step 3). |
| `/api/og/saint/[slug]` | N/A | Node.js runtime (`export const runtime = 'nodejs'`) endpoint:<br>- Default (`1200x630`): Renders with static `.ttf` `EB Garamond` + `<uuid>.jpg` portrait, compressed via `sharp(...).jpeg({ quality: 82 })` to **`< 200 KB`** so WhatsApp never drops previews.<br>- `?format=card` (`1080x1350`): Requires authenticated session (`401` otherwise); generates high-res downloadable **Quote Image Card** (button hidden in UI when `message_quote` is null). |

### Critical Rules Preserved Across Reader Helpers

1. **Title stripping for monograms & quick buttons:** Strip leading Catholic honorifics (`Pope Saint`, `Saint`, `St.`, `Blessed`, `Venerable`, `Our Lady of`) before extracting the portrait monogram initial and `"Pray with [ShortName]"` label.
2. **Rubric styling fix:** Style *only* parenthetical stage/rubric lines matching `/^\(.*\)$/` as `.rubric` — remove the prototype's `/^Pray /` heuristic, which otherwise corrupts spoken prayer lines in *The Angelus* and *Regina Caeli*.
3. **Hardened `safeNextPath`:** Reject backslashes (`\`), protocol-relative (`//`), ASCII control chars, `/login`, `/register`, `/forgot-password`, and `/auth/*`; parse against `new URL(next, 'https://saintly.local')` and verify `url.origin === 'https://saintly.local'` (else fall back to `'/'`).

### Universal Landing Page, Preview Gate & Public WhatsApp Link Previews

Because individual accounts are mandatory, **never** issue HTTP `307` redirects in middleware on shareable reader routes (`/`, `/saints/[slug]`, `/saints/[slug]/prayers`, `/saints/[slug]/prayers/[prayerSlug]`, `/saints/[slug]/novena`, `/prayers/[slug]`, `/prayers/novenas/[slug]`):
1. `generateMetadata()` calls narrow `SECURITY DEFINER` RPCs (`get_saint_og_preview`, `get_prayer_og_preview`, or `get_standalone_novena_og_preview`) returning only safe preview fields for `published` rows (using `teaser` -> `fallback_excerpt` when `message_quote` is null).
2. Each page checks `await supabase.auth.getUser()` (never `getSession()`):
   - **If unauthenticated on `/`:** Emit HTTP `200` with `Cache-Control: private, no-store` and header `X-Saintly-Auth: gate`. Render the responsive `960px` **SAINTLY Landing Page** (`LandingPage`) highlighting the 4 devotional pillars with **Create Account** (`/register`) and **Sign In** (`/login`) CTAs — **zero protected content serialized into the RSC payload.**
   - **If unauthenticated on shared deep links (`/saints/**`, `/prayers/**`, `/favourites`):** Emit HTTP `200` with `Cache-Control: private, no-store` and header `X-Saintly-Auth: gate`. Render the calm **SAINTLY Preview Gate** (`SignInGate`) showing only the public preview title/feast + brief overview of SAINTLY with **Sign In** (`/login?next=...`) and **Create Account** (`/register?next=...`) buttons — **never querying or serializing `background`, `life`, prayer texts, novenas, or user state into the RSC payload.**
   - **If authenticated:** Query published content with `.eq('status', 'published')` and render with `X-Saintly-Auth: authenticated`.

### Admin CMS Routes (`/admin`)

Protected by `middleware.ts`, every `/admin/**/page.tsx` via `supabase.auth.getUser()`, Server Actions (`requireAdmin()`), and PostgreSQL RLS (`public.is_admin()`):

| Route | Purpose |
| --- | --- |
| `/admin` | Overview: counts of Published/Draft saints, daily prayers, and standalone novenas, Today's scheduled Saint of the Day preview, and `+ Add Saint` / `+ Add Daily Prayer` / `+ Add Novena` buttons. |
| `/admin/saints` | Searchable list of all saints (`Published` / `Draft` badges, feast date, prayer/novena presence) with Month filter, `"Missing portrait"` quick filter, and pagination for managing 200–365+ saints. |
| `/admin/saints/new` & `/admin/saints/[id]` | Responsive split-pane (`Form + 390px Mobile Preview` >= 960px; `Edit \| Live Preview` toggle < 960px):<br>- **Required to publish:** Name, Feast Day (`Month` + valid `Day`), Story (`background` + `life`).<br>- **Recommended (optional on publish):** Portrait upload (accepts `JPEG/PNG/WebP/HEIC/HEIF` up to `15 MB`; processed server-side by `sharp` to strip EXIF/GPS, validate magic bytes, resize max `1600px`, encode baseline `.jpg`, save as immutable `<uuid>.jpg`, delete replaced/removed orphans, and auto-extract luminance-clamped dark tints `<= 0.18` relative luminance + tap-to-center focal point; when omitted, `portrait_path = null` renders the Marian monogram hero cleanly).<br>- **Optional collapsible cards:** Identity & Patronage (`subtitle`, `rank`, `lived`, `patron_of`, `honours`, `teaser`), Message & Quote (`quote`, `source`, `reflection`), Saint Prayers, 9-Day Novena, Credits & Source (`portrait_credit`, `https://` `source_url`).<br>- **Slug policy:** Auto-generated via NFD diacritic stripping (`Thérèse` -> `therese`) with `-2` collision suffixing; **locked once `published_at` is set** so shared WhatsApp URLs never break.<br>- Actions: `Save Draft` (allows missing portrait/story), `Publish` / `Unpublish` (preserves original `published_at`), `Delete` (with confirmation + storage cleanup). |
| `/admin/prayers` & `/admin/prayers/new` & `/admin/prayers/[id]` | Manage `daily_prayers`: Title, Category (`morning`, `evening`, `devotion`, `common`), Kind/Attribution, optional Note, Prayer Text (multi-paragraph with `(parenthetical rubric)` hint), Draft/Published toggle, Live Mobile Reader Preview. |
| `/admin/novenas` & `/admin/novenas/new` & `/admin/novenas/[id]` | Manage standalone 9-day novenas (`standalone_novenas`): Title, Subtitle, When Prayed, Opening/Closing prayers, Invocation, 9 Daily Themes & Reflections, Sort Order, Draft/Published toggle (slug locked once `published_at` is set), and responsive Split (`>= 960px`) / `Edit \| Live Preview` (`< 960px`) mobile preview. |

---

## 4. Tech Stack & Hosting Profile

| Layer | Choice | Rationale |
| --- | --- | --- |
| **Framework** | Next.js 15+ (App Router, TypeScript, React 19) | SSR metadata for WhatsApp previews, Server Actions, bundled `next/font/google`, unified deploy. |
| **Styling** | Tailwind CSS v4 + CSS custom properties | Exact Marian palette tokens (`#0a2a59`, `#d6a644`, `#8a6314`, `#8ba9cd`), dark mode, `--reader-scale`. |
| **Image Processing** | `sharp` (Node.js server-side) | Normalizes iPhone `HEIC`/large uploads, strips EXIF GPS, enforces `< 200 KB` JPEG OG previews for WhatsApp, computes dark-clamped tints. |
| **Database, Auth & Storage** | **Supabase Pro ($25/mo)** | Eliminates 7-day auto-pause trap; Postgres + daily backups, Email + Password Auth with 6-digit OTP email verification/recovery, RLS, Storage. |
| **Auth Email Delivery** | **Resend** (custom `mail.<domain>`) + local **Mailpit** | Local Mailpit handles Stage 1 dev; Stage 2 custom domain + Resend (SPF/DKIM/DMARC; Pro tier recommended above 100 sign-ups/day) ensures Primary inbox delivery for 6-digit registration/reset codes. |
| **Bot Protection** | **Cloudflare Turnstile** (Supabase `auth.captcha` + server `siteverify`) | Prevents direct POST abuse against `auth/v1/otp` and protects `/login` & `/register` email-existence checks against enumeration bots; uses dummy keys (`1x00000000000000000000AA`) in local/E2E CI. |
| **Offline PWA** | `@serwist/next` + `serwist` + `IndexedDB` | Precaches app shell & `EB Garamond`; separates HTML vs RSC caches, caches authenticated content + offline sync queue, and purges cleanly on sign-out. |
| **Share Cards** | `next/og` (`ImageResponse`) + `sharp` | Renders `1200x630` `< 200 KB` JPEG OG previews and authenticated `1080x1350` Quote Cards using static `.ttf` `EB Garamond`. |
| **Validation & Testing** | `zod`, `vitest`, `@testing-library/react`, `@playwright/test` | Strict CMS schemas, calendar/auth unit coverage, local Postgres RLS tests, and mobile/desktop E2E flows. |
| **Deployment** | **Vercel** | Zero-ops Next.js hosting, Node/Edge routes, preview deployments. |

---

## 5. Database Schema, Storage & RLS Policies

All migrations live under `supabase/migrations/` alongside `supabase/config.toml` (configuring Auth rate limits, Turnstile captcha, and custom OTP email templates including `{{ .Token }}` / `{{ .TokenHash }}`).

### 5.1 Core Tables, Constraints & Triggers

```sql
-- Profiles & roles (linked 1:1 to auth.users)
-- Milestone 6 migration (20261130000001_auth_names_and_password_state.sql) adds
-- first_name, last_name, password_configured, and profiles_email_lower_idx.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  first_name text not null default '' check (char_length(first_name) <= 60),
  last_name text not null default '' check (char_length(last_name) <= 60),
  display_name text check (display_name is null or char_length(display_name) <= 120),
  role text not null default 'user' check (role in ('user', 'admin')),
  password_configured boolean not null default false,
  reader_step smallint not null default 1 check (reader_step between 0 and 3),
  theme_pref text not null default 'system' check (theme_pref in ('system', 'light', 'dark')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index profiles_email_lower_idx on public.profiles (lower(email));

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_first text := left(btrim(coalesce(new.raw_user_meta_data ->> 'first_name', '')), 60);
  v_last text := left(btrim(coalesce(new.raw_user_meta_data ->> 'last_name', '')), 60);
  v_display text := left(
    coalesce(
      nullif(btrim(concat_ws(' ', nullif(v_first, ''), nullif(v_last, ''))), ''),
      nullif(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')), '')
    ),
    120
  );
begin
  insert into public.profiles (id, email, first_name, last_name, display_name)
  values (
    new.id,
    coalesce(new.email, ''),
    v_first,
    v_last,
    v_display
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_user_email_sync()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_first text := nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'first_name', '')), 60), '');
  v_last text := nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'last_name', '')), 60), '');
begin
  update public.profiles
  set
    email = coalesce(new.email, ''),
    first_name = coalesce(v_first, first_name),
    last_name = coalesce(v_last, last_name),
    display_name = coalesce(
      left(
        nullif(
          btrim(concat_ws(' ', nullif(coalesce(v_first, first_name), ''), nullif(coalesce(v_last, last_name), ''))),
          ''
        ),
        120
      ),
      left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), 120),
      display_name
    ),
    updated_at = now()
  where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_updated
  after update of email, raw_user_meta_data on auth.users
  for each row execute function public.handle_user_email_sync();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

-- Hardened profile update guard: exempts trusted DB/service_role contexts;
-- raises exception rather than silently dropping unauthorized role/email edits.
create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_trusted boolean :=
    current_user in ('postgres', 'supabase_admin', 'supabase_auth_admin', 'service_role')
    or coalesce(
      nullif(current_setting('request.jwt.claim.role', true), ''),
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'),
      ''
    ) = 'service_role';
begin
  new.id := old.id;
  new.created_at := old.created_at;

  if not v_trusted then
    if new.role is distinct from old.role
      or new.email is distinct from old.email
      or new.password_configured is distinct from old.password_configured then
      raise exception 'permission denied: cannot modify protected profile fields'
        using errcode = '42501';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_guard_update
  before update on public.profiles
  for each row execute function public.guard_profile_update();

-- Helper validating 9-day novena JSONB payload
create or replace function public.is_valid_novena_days(p_days jsonb)
returns boolean
language sql
immutable
as $$
  select
    jsonb_typeof(p_days) = 'array'
    and jsonb_array_length(p_days) = 9
    and not exists (
      select 1
      from jsonb_array_elements(p_days) as elem
      where jsonb_typeof(elem) <> 'object'
        or jsonb_typeof(elem -> 'theme') <> 'string'
        or btrim(elem ->> 'theme') = ''
        or jsonb_typeof(elem -> 'text') <> 'string'
        or btrim(elem ->> 'text') = ''
    );
$$;

-- Saints: draft-tolerant nulls, strict publish & calendar constraints
create table public.saints (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name text not null check (btrim(name) <> '' and char_length(name) <= 120),
  subtitle text check (subtitle is null or char_length(subtitle) <= 180),
  feast_month smallint not null check (feast_month between 1 and 12),
  feast_day smallint not null check (
    feast_day between 1 and (array[31,29,31,30,31,30,31,31,30,31,30,31])[feast_month]
  ),
  rank text check (rank is null or char_length(rank) <= 60),
  lived text check (lived is null or char_length(lived) <= 80),
  patron_of text[] not null default '{}' check (
    cardinality(patron_of) = 0
    or (array_ndims(patron_of) = 1 and array_position(patron_of, null) is null)
  ),
  honours text check (honours is null or char_length(honours) <= 180),
  teaser text check (teaser is null or char_length(teaser) <= 240),
  background text not null default '',
  life text[] not null default '{}' check (
    cardinality(life) = 0
    or (array_ndims(life) = 1 and array_position(life, null) is null)
  ),
  message_quote text,
  message_source text,
  message_text text,
  portrait_path text check (
    portrait_path is null
    or portrait_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
  ),
  portrait_alt text not null default '',
  portrait_credit text,
  portrait_pos_x smallint not null default 50 check (portrait_pos_x between 0 and 100),
  portrait_pos_y smallint not null default 20 check (portrait_pos_y between 0 and 100),
  tint_primary text not null default '#0a2a59' check (tint_primary ~ '^#[0-9a-fA-F]{6}$'),
  tint_secondary text not null default '#1c4478' check (tint_secondary ~ '^#[0-9a-fA-F]{6}$'),
  source_url text check (source_url is null or source_url ~ '^https://'),
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Milestone 7 migration (20261206000001_standalone_novenas_and_optional_portraits.sql)
  -- relaxes saints_published_completeness to allow portrait_path is null (Marian monogram fallback)
  -- while retaining the immutable <uuid>.jpg regex check whenever a portrait is uploaded.
  constraint saints_published_completeness check (
    status = 'draft'
    or (
      btrim(name) <> ''
      and btrim(background) <> ''
      and cardinality(life) >= 1
    )
  )
);

create index saints_published_feast_idx on public.saints (status, feast_month, feast_day, slug);
create index saints_patron_gin_idx on public.saints using gin (patron_of);

create trigger saints_set_updated_at
  before update on public.saints
  for each row execute function public.set_updated_at();

-- Optional prayers belonging to a saint (0..N)
create table public.saint_prayers (
  id uuid primary key default gen_random_uuid(),
  saint_id uuid not null references public.saints (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  title text not null check (btrim(title) <> '' and char_length(title) <= 160),
  kind text not null default 'Prayer',
  note text,
  text text[] not null check (
    array_ndims(text) = 1 and cardinality(text) >= 1 and array_position(text, null) is null
  ),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (saint_id, slug)
);

create index saint_prayers_saint_sort_idx on public.saint_prayers (saint_id, sort_order);

create trigger saint_prayers_set_updated_at
  before update on public.saint_prayers
  for each row execute function public.set_updated_at();

-- Optional 9-day novena belonging to a saint (0..1)
create table public.saint_novenas (
  id uuid primary key default gen_random_uuid(),
  saint_id uuid not null unique references public.saints (id) on delete cascade,
  title text not null check (btrim(title) <> '' and char_length(title) <= 160),
  when_prayed text,
  opening text[] not null check (
    array_ndims(opening) = 1 and cardinality(opening) >= 1 and array_position(opening, null) is null
  ),
  closing text[] not null default array['Pray one Our Father, one Hail Mary and one Glory Be.'] check (
    array_ndims(closing) = 1 and cardinality(closing) >= 1 and array_position(closing, null) is null
  ),
  invocation text not null check (btrim(invocation) <> ''),
  days jsonb not null check (public.is_valid_novena_days(days)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger saint_novenas_set_updated_at
  before update on public.saint_novenas
  for each row execute function public.set_updated_at();

-- Daily prayers, evening prayers, Catholic devotions, and common prayers
create table public.daily_prayers (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  title text not null check (btrim(title) <> '' and char_length(title) <= 160),
  category text not null check (category in ('morning', 'evening', 'devotion', 'common')),
  kind text not null default 'Traditional',
  note text,
  text text[] not null check (
    array_ndims(text) = 1 and cardinality(text) >= 1 and array_position(text, null) is null
  ),
  sort_order integer not null default 0,
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index daily_prayers_cat_sort_idx on public.daily_prayers (status, category, sort_order, slug);

create trigger daily_prayers_set_updated_at
  before update on public.daily_prayers
  for each row execute function public.set_updated_at();

-- Per-user favourites
create table public.user_favourites (
  user_id uuid not null references public.profiles (id) on delete cascade,
  saint_id uuid not null references public.saints (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, saint_id)
);

-- Per-user 9-day novena progress & optional private intention
-- References saint_novenas(saint_id) so disabling a saint's novena cleans up dangling progress cleanly.
create table public.user_novena_progress (
  user_id uuid not null references public.profiles (id) on delete cascade,
  saint_id uuid not null references public.saint_novenas (saint_id) on delete cascade,
  completed_days boolean[] not null
    default array[false,false,false,false,false,false,false,false,false]
    check (
      array_ndims(completed_days) = 1
      and cardinality(completed_days) = 9
      and array_position(completed_days, null) is null
    ),
  intention text check (intention is null or char_length(intention) <= 500),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, saint_id)
);

create trigger user_novena_set_updated_at
  before update on public.user_novena_progress
  for each row execute function public.set_updated_at();

-- Standalone / general devotion 9-day novenas (Milestone 7)
create table public.standalone_novenas (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  title text not null check (btrim(title) <> '' and char_length(title) <= 160),
  subtitle text check (subtitle is null or char_length(subtitle) <= 180),
  when_prayed text check (when_prayed is null or char_length(when_prayed) <= 180),
  opening text[] not null check (
    array_ndims(opening) = 1 and cardinality(opening) >= 1 and array_position(opening, null) is null
  ),
  closing text[] not null default array['Pray one Our Father, one Hail Mary and one Glory Be.'] check (
    array_ndims(closing) = 1 and cardinality(closing) >= 1 and array_position(closing, null) is null
  ),
  invocation text not null check (btrim(invocation) <> '' and char_length(invocation) <= 200),
  days jsonb not null check (public.is_valid_novena_days(days)),
  sort_order integer not null default 0,
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index standalone_novenas_status_sort_idx
  on public.standalone_novenas (status, sort_order, slug);

create trigger standalone_novenas_set_updated_at
  before update on public.standalone_novenas
  for each row execute function public.set_updated_at();

-- Per-user 9-day progress & optional private intention for standalone novenas (Milestone 7)
create table public.user_standalone_novena_progress (
  user_id uuid not null references public.profiles (id) on delete cascade,
  novena_id uuid not null references public.standalone_novenas (id) on delete cascade,
  completed_days boolean[] not null
    default array[false,false,false,false,false,false,false,false,false]
    check (
      array_ndims(completed_days) = 1
      and cardinality(completed_days) = 9
      and array_position(completed_days, null) is null
    ),
  intention text check (intention is null or char_length(intention) <= 500),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, novena_id)
);

create trigger user_standalone_novena_set_updated_at
  before update on public.user_standalone_novena_progress
  for each row execute function public.set_updated_at();
```

### 5.2 Transactional Admin Save & Narrow Public OG Preview RPCs

- **`public.admin_save_saint(p_saint jsonb, p_prayers jsonb, p_novena jsonb)`** (`SECURITY INVOKER`, enforcing `public.is_admin()`): Performs an atomic transaction across `saints`, `saint_prayers`, and `saint_novenas` so a validation error never leaves a published saint partially updated. Preserves `coalesce(saints.published_at, now())` on subsequent edits and rejects `slug` changes once `published_at is not null`.
- **Narrow Public OG Preview RPCs** (callable by `anon, authenticated`, returning *only* published preview metadata):

```sql
create or replace function public.get_saint_og_preview(p_slug text)
returns table (
  slug text,
  name text,
  subtitle text,
  feast_month smallint,
  feast_day smallint,
  teaser text,
  fallback_excerpt text,
  message_quote text,
  message_source text,
  portrait_path text,
  tint_primary text,
  tint_secondary text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    s.slug, s.name, s.subtitle, s.feast_month, s.feast_day,
    s.teaser, left(s.background, 160) as fallback_excerpt,
    s.message_quote, s.message_source, s.portrait_path,
    s.tint_primary, s.tint_secondary
  from public.saints s
  where s.slug = p_slug and s.status = 'published'
  limit 1;
$$;

revoke all on function public.get_saint_og_preview(text) from public;
grant execute on function public.get_saint_og_preview(text) to anon, authenticated;

create or replace function public.get_prayer_og_preview(p_slug text, p_saint_slug text default null)
returns table (
  title text,
  subtitle text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    case
      when p_saint_slug is not null then (
        select sp.title from public.saint_prayers sp
        join public.saints s on s.id = sp.saint_id
        where s.slug = p_saint_slug and s.status = 'published' and sp.slug = p_slug
        limit 1
      )
      else (
        select dp.title from public.daily_prayers dp
        where dp.slug = p_slug and dp.status = 'published'
        limit 1
      )
    end as title,
    case
      when p_saint_slug is not null then (
        select s.name from public.saint_prayers sp
        join public.saints s on s.id = sp.saint_id
        where s.slug = p_saint_slug and s.status = 'published' and sp.slug = p_slug
        limit 1
      )
      else (
        select dp.kind from public.daily_prayers dp
        where dp.slug = p_slug and dp.status = 'published'
        limit 1
      )
    end as subtitle;
$$;

revoke all on function public.get_prayer_og_preview(text, text) from public;
grant execute on function public.get_prayer_og_preview(text, text) to anon, authenticated;

create or replace function public.get_standalone_novena_og_preview(p_slug text)
returns table (
  slug text,
  title text,
  subtitle text,
  when_prayed text
)
language sql
stable
security definer
set search_path = public
as $$
  select n.slug, n.title, n.subtitle, n.when_prayed
  from public.standalone_novenas n
  where n.slug = p_slug and n.status = 'published'
  limit 1;
$$;

revoke all on function public.get_standalone_novena_og_preview(text) from public;
grant execute on function public.get_standalone_novena_og_preview(text) to anon, authenticated;
```

### 5.3 Row-Level Security (RLS) & Storage Policies

All reader queries in Next.js must also explicitly pass `.eq('status', 'published')` and use `saints!inner(...)` / `standalone_novenas!inner(...)` on joins from `user_favourites`, `user_novena_progress`, and `user_standalone_novena_progress` so (a) admins viewing reader routes see the exact same published catalog/Saint of the Day as relatives, and (b) unpublishing a saint or standalone novena never produces null-join runtime crashes.

```sql
alter table public.profiles enable row level security;
alter table public.saints enable row level security;
alter table public.saint_prayers enable row level security;
alter table public.saint_novenas enable row level security;
alter table public.daily_prayers enable row level security;
alter table public.user_favourites enable row level security;
alter table public.user_novena_progress enable row level security;
alter table public.standalone_novenas enable row level security;
alter table public.user_standalone_novena_progress enable row level security;

-- Profiles: strictly own row (admin promotion uses server-only service_role; zero bulk user-email exposure)
create policy "profiles_select_own"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy "profiles_update_own"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Saints
create policy "saints_select_published_or_admin"
  on public.saints for select to authenticated
  using (status = 'published' or (select public.is_admin()));

create policy "saints_admin_insert"
  on public.saints for insert to authenticated
  with check ((select public.is_admin()));

create policy "saints_admin_update"
  on public.saints for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "saints_admin_delete"
  on public.saints for delete to authenticated
  using ((select public.is_admin()));

-- Saint Prayers
create policy "saint_prayers_select_published_or_admin"
  on public.saint_prayers for select to authenticated
  using (
    (select public.is_admin())
    or exists (select 1 from public.saints s where s.id = saint_id and s.status = 'published')
  );

create policy "saint_prayers_admin_insert"
  on public.saint_prayers for insert to authenticated
  with check ((select public.is_admin()));

create policy "saint_prayers_admin_update"
  on public.saint_prayers for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "saint_prayers_admin_delete"
  on public.saint_prayers for delete to authenticated
  using ((select public.is_admin()));

-- Saint Novenas
create policy "saint_novenas_select_published_or_admin"
  on public.saint_novenas for select to authenticated
  using (
    (select public.is_admin())
    or exists (select 1 from public.saints s where s.id = saint_id and s.status = 'published')
  );

create policy "saint_novenas_admin_insert"
  on public.saint_novenas for insert to authenticated
  with check ((select public.is_admin()));

create policy "saint_novenas_admin_update"
  on public.saint_novenas for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "saint_novenas_admin_delete"
  on public.saint_novenas for delete to authenticated
  using ((select public.is_admin()));

-- Daily Prayers
create policy "daily_prayers_select_published_or_admin"
  on public.daily_prayers for select to authenticated
  using (status = 'published' or (select public.is_admin()));

create policy "daily_prayers_admin_insert"
  on public.daily_prayers for insert to authenticated
  with check ((select public.is_admin()));

create policy "daily_prayers_admin_update"
  on public.daily_prayers for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "daily_prayers_admin_delete"
  on public.daily_prayers for delete to authenticated
  using ((select public.is_admin()));

-- User Favourites & Novena Progress: strictly isolated per user + prevents probing draft UUIDs
create policy "user_favourites_own_all"
  on public.user_favourites for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.saints s where s.id = saint_id and s.status = 'published')
  );

create policy "user_novena_own_all"
  on public.user_novena_progress for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.saints s where s.id = saint_id and s.status = 'published')
  );

-- Standalone Novenas (Milestone 7)
create policy "standalone_novenas_select_published_or_admin"
  on public.standalone_novenas for select to authenticated
  using (status = 'published' or (select public.is_admin()));

create policy "standalone_novenas_admin_insert"
  on public.standalone_novenas for insert to authenticated
  with check ((select public.is_admin()));

create policy "standalone_novenas_admin_update"
  on public.standalone_novenas for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "standalone_novenas_admin_delete"
  on public.standalone_novenas for delete to authenticated
  using ((select public.is_admin()));

-- User Standalone Novena Progress: strictly isolated per user + published novenas only
create policy "user_standalone_novena_own_all"
  on public.user_standalone_novena_progress for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.standalone_novenas n
      where n.id = novena_id and n.status = 'published'
    )
  );

-- Storage bucket: immutable server-normalized JPEG portraits (5 MB max)
-- Note: bucket public = true allows direct CDN GET by UUID key without granting anon .list() on storage.objects.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('saint-portraits', 'saint-portraits', true, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

create policy "portraits_admin_select"
  on storage.objects for select to authenticated
  using (bucket_id = 'saint-portraits' and (select public.is_admin()));

create policy "portraits_admin_insert"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'saint-portraits' and (select public.is_admin()));

create policy "portraits_admin_delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'saint-portraits' and (select public.is_admin()));
```

---

## 6. Saint of the Day Selection & Seed Data Plan

### Deterministic Local-Date Selection

1. Query `status = 'published'` saints ordered canonically by `(feast_month, feast_day, slug)`.
2. If `publishedSaints.length === 0`, return `null` and render a calm empty state on `/` (never compute `% 0`).
3. Check if one or more published saints match the reader's local `(month, day)` (from `saintly_tz` cookie or valid `?date=YYYY-MM-DD` round-trip override).
   - **Feb 29 handling:** In non-leap years (`!isLeapYear(year)`), saints with `feast_month = 2, feast_day = 29` are observed on **February 28** so they never disappear or drift to March 1.
   - If 1 matches: show that saint with `isFeast = true`.
   - If 2+ share the feast day: select primary deterministically via `localDate.getFullYear() % matches.length` (`isFeast = true`) and surface the co-feast saint(s) in Today's Co-feast banner.
4. Otherwise rotate via `dayOfYear(localDate) % publishedSaints.length` (`isFeast = false`).
5. Validate `?date=YYYY-MM-DD` strictly (parse integers and assert round-trip `d.getFullYear() === y && d.getMonth() + 1 === m && d.getDate() === day`, ignoring malformed/overflow dates like `2026-02-31`).

### Seed Data Migration (`scripts/seed.ts`)

1. **Local bundled portraits (`scripts/seed-assets/`):** Commit local copies of the 5 public-domain portraits from `prototype` under `scripts/seed-assets/` and normalize them through `sharp` into `<uuid>.jpg` in `saint-portraits` during `npm run seed` — zero runtime or CI dependency on `wikimedia.org`.
2. **Migrate all 5 prototype saints** (`joseph`, `anthony`, `padre-pio`, `therese`, `francis`) including `honours`, biographies, quotes, saint prayers, and 9-day novenas.
3. **Expanded Daily Prayers & Devotions (`SEED_DAILY_PRAYERS` in `src/lib/saints/seed-data.ts`, `status = 'published'`):** Keep the 12 core traditional prayers (4 common + 8 starter Morning/Evening/Devotion prayers) and expand to ~24 verified public-domain Catholic prayers across all four categories (`morning`, `evening`, `devotion`, `common` — e.g., Acts of Faith/Hope/Love, *Sub Tuum Praesidium*, *Anima Christi*, *Prayer Before Meals / Grace After Meals*, *Morning Consecration to Mary*, *Divine Mercy Chaplet*, *Litany of Loreto / Litany of Humility*, *Fatima Prayers*, and *Night Examination of Conscience*).
4. **Curated Novenas & Traditional Saint Prayers (`src/lib/saints/novena-seed-data.ts`):**
   - **5 Core Standalone Novenas (`standalone_novenas`):** *Sacred Heart of Jesus*, *Holy Spirit*, *Divine Mercy*, *Novena of Surrender*, and *Our Lady of Perpetual Help*.
   - **~15–20 Curated Saint & Marian Novenas** plus **famous traditional public-domain saint prayers** (e.g., St. Francis, St. Joseph, St. Patrick, St. Teresa of Ávila, St. Thomas Aquinas, St. Padre Pio, St. Thérèse) keyed by canonical saint slug and merged idempotently without wiping `user_novena_progress` or `user_standalone_novena_progress`.

### Liturgical-Year Saints Importer (`scripts/import-mycatholic-saints.ts`)

1. **Local CLI command (`npm run import:saints`):** Resumable, idempotent CLI backed by pure HTML/JSON parser `src/lib/saints/mycatholic-parser.ts` (zero new npm dependencies) that imports the full liturgical-year saints calendar from `https://mycatholic.life/saints/saints-of-the-liturgical-year/` directly into the configured Supabase database.
2. **CLI flags:** `--dry-run`, `--month=1..12`, `--limit=N`, `--status=published|draft` (default `published`), `--from-file=<path.json>` (offline/manual JSON fallback), and `--delay-ms=750` polite rate-limiting. Stops and reports cleanly if any anti-bot/CAPTCHA gate is encountered (never bypasses challenges).
3. **Attribution, slugs & portrait normalization:** Keeps verbatim third-party biographies out of Git while persisting `source_url` attribution on each saint row; preserves canonical slugs (`joseph`, `anthony`, `padre-pio`, `therese`, `francis`) so existing shared links and E2E tests never break; normalizes downloaded portraits with `sharp` into `saint-portraits/<uuid>.jpg` (falling back cleanly to `portrait_path = null` Marian monogram hero if a portrait is unavailable); merges each saint's source closing prayer alongside curated traditional prayers/novenas from `novena-seed-data.ts` without deleting `user_novena_progress` or `user_favourites`.

---

## 7. PWA & Offline Architecture

- **Manifest (`src/app/manifest.ts`):** `name: "SAINTLY"`, `short_name: "SAINTLY"`, `theme_color: "#0a2a59"`, `background_color: "#f5f8fc"`, `display: "standalone"`, `orientation: "portrait"`, custom Royal Blue & Heavenly Gold icons (`192`, `512`, `maskable`, Apple touch icon).
- **Offline Caching (`src/app/sw.ts` via Serwist) & Privacy Rules:**
  - **Precache:** App shell, `/offline` fallback, SVG icons, and self-hosted `EB Garamond` fonts.
  - **CacheFirst:** Immutable `<uuid>.jpg` assets in `saint-portraits` (bounded LRU expiration).
  - **NetworkOnly (never cached):** `/admin/**`, `/account`, `/login`, `/register`, `/forgot-password`, `/auth/**`, `/api/**` (except `/api/offline-pack`).
  - **HTML vs. RSC Separation + Auth Cache Guard:** Separate caches (`saintly-pages-html` vs. `saintly-pages-rsc` keyed by `request.headers.get('RSC') === '1'`) covering `/`, `/saints`, `/saints/[slug]`, `/saints/[slug]/prayers`, `/saints/[slug]/prayers/[prayerSlug]`, `/saints/[slug]/novena`, `/prayers`, `/prayers/[slug]`, `/prayers/novenas/[slug]`, and `/favourites`. A Serwist `cacheWillUpdate` plugin **refuses to cache any response lacking `X-Saintly-Auth: authenticated`** so HTTP `200` Sign-In Gates (`X-Saintly-Auth: gate`, `Cache-Control: private, no-store`) never poison offline storage.
  - **Authenticated Offline Sync (`IndexedDB`):** Signed-in sessions sync a compact `/api/offline-pack` JSON snapshot of published saints, prayers, saint novenas, standalone novenas (`standaloneNovenas`), and user state (`novenaProgress`, `standaloneNovenaProgress`) to `IndexedDB` (with backward-compatible empty-array defaults for older cached snapshots and paginated `saint_prayers` fetching so 365+ saints never truncate past PostgREST's 1,000-row cap), plus a lightweight mutation queue for offline `Favourite`, `Novena` day, and `'standalone_novena_day'` toggles (flushed automatically when reconnecting, with clear status toast).
  - **Mandatory Sign-Out Purge:** `Sign Out` (and `onAuthStateChange` `SIGNED_OUT` or `user.id` switch) deletes `saintly-pages-html`, `saintly-pages-rsc`, clears `IndexedDB` offline pack/queue, and deletes user-scoped `localStorage` entries before redirecting to `/login` — preventing User B or an unauthenticated viewer on a shared family device from reading User A's private novena intentions or gated stories.

---

## 8. Commands, Project Structure, Code Style, Testing & Boundaries

### Commands

```bash
# Local development & Supabase stack
npx supabase start           # Local Postgres, Auth, Storage, and Mailpit (http://localhost:54324)
npm run dev                  # Next.js dev server on http://localhost:3000

# Code quality & verification
npm run lint                 # ESLint (next/core-web-vitals + TypeScript)
npm run typecheck            # tsc --noEmit
npm test                     # Vitest unit & component suite (npm test -- --coverage for coverage)
npm run test:e2e             # Playwright end-to-end suite against local Next.js + Supabase
npm run build                # Production Next.js build (including Serwist service worker)

# Database & seed
npx supabase db push         # Apply migrations in supabase/migrations/
npm run seed                 # Run scripts/seed.ts (normalizes bundled portraits + seeds catalog & standalone novenas)
npm run import:saints        # Run scripts/import-mycatholic-saints.ts (--dry-run, --month=, --limit=, --from-file=)
```

### Project Structure

```text
src/
  assets/fonts/              # Static EB Garamond .ttf files for next/og rendering
  app/
    (auth)/
      login/                 # Existence-aware Email + Password login + Turnstile
      register/              # 3-step registration (Name/Email -> 6-digit OTP -> 4-rule Password)
      forgot-password/       # 3-step in-screen 6-digit password reset
    auth/callback/           # Email token_hash fallback + admin bootstrap + safeNextPath
    (reader)/                # 480px cozy reader shell + bottom tabbar (960px LandingPage on signed-out /)
      page.tsx               # Signed-out LandingPage / Signed-in personalized Today tab
      saints/                # Saints Library + /saints/[slug] + /prayers + /novena
      prayers/               # Daily | Novenas | Saint Prayers + /prayers/[slug] + /prayers/novenas/[slug]
      favourites/            # Saved saints
      account/               # Profile Name, Change Password, theme/scale, sign out, self-delete, admin entry
    admin/                   # Wide 1120px CMS (>= 960px split, < 960px Edit|Preview toggle): saints/, prayers/, novenas/
    api/
      auth/bootstrap-admin/  # Idempotent post-auth INITIAL_ADMIN_EMAILS check
      offline-pack/          # Authenticated IndexedDB offline bundle endpoint
      og/saint/[slug]/       # Node.js < 200 KB JPEG OG preview + auth-only 1080x1350 Quote Card
    manifest.ts              # SAINTLY PWA manifest
    sw.ts                    # Serwist service worker
  components/
    auth/                    # LoginForm, RegisterForm, ForgotPasswordForm, PasswordChecklist
    reader/                  # LandingPage, AccountAvatarLink, TabBar, SaintHero, PrayerReader, NovenaTracker, SignInGate, QuoteCardModal
    admin/                   # SaintForm, FocalPointPicker, PrayerForm, StandaloneNovenaForm, MobileLivePreview
    ui/                      # Buttons, Cards, Chips, Toast
  lib/
    supabase/                # client.ts, server.ts, admin.ts (service_role), middleware.ts
    saints/                  # rotation.ts, schemas.ts, standalone-novena-schemas.ts, novena-seed-data.ts, mycatholic-parser.ts, format.ts
    auth/                    # guards.ts, safe-next-path.ts, password-schemas.ts (4-rule password + Turnstile siteverify)
    offline/                 # idb.ts, purge.ts (sign-out cache/storage wipe)
supabase/
  config.toml                # Auth rate limits, Turnstile captcha config, custom OTP templates
  migrations/                # SQL schema, triggers, RPCs, RLS, storage bucket
scripts/
  seed-assets/               # Bundled local copies of the 5 public-domain prototype portraits
  seed.ts                    # Prototype migration + expanded daily prayers + curated/standalone novenas
  import-mycatholic-saints.ts # Local liturgical-year saints importer CLI (with --dry-run & --from-file)
tests/
  unit/                      # rotation, Feb 29, calendar checks, safeNextPath, rubric/title helpers
  integration/               # Supabase RLS tests against local Postgres
e2e/                         # Playwright flows (OG tags + Gate, 6-digit OTP, 4 tabs, novena, mobile+desktop admin)
docs/
  intent/saintly.md
  spec/saintly-v1.md
prototype/                   # Archived static prototype moved during Phase 2 scaffolding
```

### Security & Next.js Configuration Mandates (`next.config.ts` & Guards)

- **`next.config.ts`:** Lock `images.remotePatterns` strictly to `${SUPABASE_URL}/storage/v1/object/public/saint-portraits/**`; emit security headers including Content-Security-Policy (`default-src 'self'`, `script-src` allowing Turnstile `challenges.cloudflare.com`, `connect-src` allowing `*.supabase.co`, `frame-ancestors 'none'`).
- **Server Auth Verification:** Always call `supabase.auth.getUser()` (never `getSession()`) inside `middleware.ts`, every `/admin/**/page.tsx`, and every Server Action / API handler.

### Code Style (Representative Example)

Server Actions use discriminated Zod schemas (`draft` vs `published`), execute atomically via RPC, preserve `published_at` and published slugs, sanitize DB error strings, and revalidate every dependent route:

```ts
'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth/guards';

const BaseSaintSchema = z.object({
  id: z.string().uuid().optional(),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  name: z.string().trim().min(2).max(120),
  feastMonth: z.number().int().min(1).max(12),
  feastDay: z.number().int().min(1).max(31),
  sourceUrl: z.string().url().startsWith('https://').nullable().optional(),
});

const SaintDraftSchema = BaseSaintSchema.extend({
  status: z.literal('draft'),
  portraitPath: z.string().nullable().optional(),
  background: z.string().trim().default(''),
  life: z.array(z.string().trim().min(1)).default([]),
});

const SaintPublishSchema = BaseSaintSchema.extend({
  status: z.literal('published'),
  portraitPath: z.string().regex(/^[0-9a-f-]{36}\.jpg$/).nullable().optional(),
  background: z.string().trim().min(20),
  life: z.array(z.string().trim().min(1)).min(1),
});

const SaveSaintInputSchema = z.discriminatedUnion('status', [SaintDraftSchema, SaintPublishSchema]);

export async function saveSaintAction(rawInput: unknown) {
  const { supabase } = await requireAdmin();
  const parsed = SaveSaintInputSchema.safeParse(rawInput);

  if (!parsed.success) {
    return { ok: false as const, error: 'Please complete all required fields.' };
  }

  const data = parsed.data;
  const maxDays = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][data.feastMonth - 1];
  if (data.feastDay > maxDays) {
    return { ok: false as const, error: 'Selected feast day is invalid for that month.' };
  }

  const { data: saved, error } = await supabase.rpc('admin_save_saint', {
    p_saint: data,
    p_prayers: [],
    p_novena: null,
  });

  if (error) {
    console.error('saveSaintAction failed', error.code);
    return { ok: false as const, error: 'Could not save saint. Please try again.' };
  }

  for (const path of [
    '/',
    '/saints',
    '/prayers',
    '/favourites',
    `/saints/${saved.slug}`,
    `/saints/${saved.slug}/prayers`,
    `/saints/${saved.slug}/novena`,
    `/api/og/saint/${saved.slug}`,
  ]) {
    revalidatePath(path);
  }

  return { ok: true as const, id: saved.id, slug: saved.slug };
}
```

### Testing Strategy

| Level | Framework & Location | Focus & Target |
| --- | --- | --- |
| **Unit** | Vitest (`tests/unit/`) | Feast/rotation determinism (`0` saints, `Feb 29` in leap/non-leap years, invalid `?date=`), `daysUntilFeast`, `safeNextPath` (`/\evil.com` block), `Draft` vs `Publish` Zod schemas (including optional-portrait publish & standalone novena schemas), `mycatholic-parser` extraction & canonical slug preservation, Saints Library pagination/chip capping, standalone novena tracker & offline queue helpers, honorific stripping, `(parenthetical)` rubric parsing, luminance tint clamping (`>= 90%` coverage on `src/lib/`). |
| **Integration (RLS)** | Vitest + Local Supabase (`tests/integration/`) | Verify `anon` cannot read `saints` / `daily_prayers` / `standalone_novenas` / `.list()` `saint-portraits`; verify `guard_profile_update()` rejects non-service `role`/`password_configured` escalation while permitting `service_role`; verify `user_favourites` / `user_novena_progress` / `user_standalone_novena_progress` block draft UUIDs and isolate private intentions; verify `get_saint_og_preview` & `get_standalone_novena_og_preview` skip drafts; verify `admin_save_saint` atomicity and published slug lock. |
| **End-to-End** | Playwright (`e2e/`) | Unauthenticated `/` Landing Page + `/saints/francis`, `/prayers/the-angelus`, and `/prayers/novenas/[slug]` HTTP `200`, valid `< 200 KB` JPEG OG metadata, and Preview Gate with zero story/prayer leak; 3-step `/register` (Name/Email -> Mailpit 6-digit code -> 4-rule Password) + personalized `"Good morning, [FirstName]"` greeting; existence-aware `/login` (unregistered email hint -> `/register?email=`, wrong password error, valid password sign-in); 3-step `/forgot-password` 6-digit reset; `/account` Name edit + Change Password; 4-tab navigation + patronage/feast search; `5+4` novena `>= 44px` buttons + `Reset days` preserving intention (saint + standalone novenas); Sign Out clears `CacheStorage`/`IndexedDB` offline data; `/admin` Draft -> Live Preview -> Publish on both desktop and mobile viewports (saints, daily prayers, and `/admin/novenas`). |

### Boundaries

- **Always do:**
  - Validate every Server Action and API payload with `zod`, verify `supabase.auth.getUser()` server-side, and keep `.eq('status', 'published')` + `saints!inner` on reader queries.
  - Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` before considering any phase complete.
- **Ask first:**
  - Changing the PostgreSQL schema, RLS policies, or adding/removing third-party npm packages or paid external services.
  - Adding any user-to-user interaction, notifications/emails, or AI-generated content features.
- **Never do:**
  - Commit `.env*` secrets, personal admin email addresses, or `SUPABASE_SERVICE_ROLE_KEY` into git-tracked files or client bundles.
  - Call `supabase.auth.getSession()` for server authorization checks.
  - Hotlink external Wikimedia Commons URLs in production saint records.
  - Remove or relax failing tests or RLS assertions to make CI pass.
  - Ship text using `#d6a644` gold on light `#ffffff`/`#f5f8fc` backgrounds (use `#8a6314` for light-surface text and `#9e7118` for light-surface non-text graphics).

---

## 9. Success Criteria & Pre-Build Decisions

### Testable Success Criteria

1. **Aunt's CMS flow (Desktop & Mobile):** An `admin` user logs into `/admin` on either desktop or phone/iPad, uploads an optional iPhone portrait (converted server-side with EXIF stripped; or omits it to use the Marian monogram hero), taps the face to set focal point, enters Name, Feast Day, and Story (leaving optional Prayers & Novena blank), saves Draft (invisible to regular users), previews live, and publishes cleanly — immediately visible on `/saints` and `/saints/[slug]` — and can likewise create, preview, and publish standalone 9-day novenas in `/admin/novenas`.
2. **Landing Page, Verified Registration & Personalized Auth Sync:** Signed-out `/` displays the responsive overview Landing Page with **Create Account** (`/register`) and **Sign In** (`/login`) CTAs; a new user registers via the 3-step flow (First Name, Last Name, 6-digit working-email verification, guided 4-rule Password), sees `"Good morning, [FirstName]"` and their initials badge, saves a saint, marks Day 1–3 of a novena with a private intention, changes reader scale (`A / A`), dark mode, Name, and Password on `/account`, signs out leaving zero cached offline data, and signs back in via Email + Password (with unregistered emails guided cleanly to `/register?email=...` and forgotten passwords recoverable via in-screen 6-digit code).
3. **Discovery & Daily Prayers:** Searching `"lost"` or `"19 March"` in Saints Library surfaces the right saint across a 365-day paginated catalog with capped patronage chips; `Today` renders local-time Morning/Evening/Devotion shortcut and unified active novena status; `Prayers` segments cleanly across ~24 `Daily` prayers, `Novenas` (Active + General Devotion + Saint Novenas), and `Saint Prayers`.
4. **WhatsApp Sharing & Quote Cards:** Unauthenticated requests to `/saints/francis` return HTTP `200` with valid `< 200 KB` JPEG `og:image` (`/api/og/saint/francis`), `og:description`, and the Sign-In Gate with zero story leak; authenticated `/api/og/saint/francis?format=card` returns a `1080x1350` PNG Quote Card when a quote exists.
5. **Accessibility & Mobile Ergonomics:** All light/dark text achieves `>= 4.5:1` contrast (`>= 3:1` for large display and non-text indicators like `.progress`), interactive controls including the `5+4` novena day circles meet `>= 44×44px` tap targets, and both reader text and saint biographies scale with `--reader-scale`.
6. **Performance & Offline Church Reading:** Mobile 4G Lighthouse check meets `LCP < 2.5s` and `CLS < 0.1` without UTC hydration shift; signed-in offline mode renders cached saints, prayers, standalone/saint novenas, bundled `EB Garamond`, and `<uuid>.jpg` portraits, queues offline novena/favourite toggles, and purges completely upon Sign Out.
7. **Full Liturgical-Year Catalog & Standalone Novenas:** `npm run import:saints -- --dry-run --limit=5` (and `--from-file=<json>`) cleanly parses liturgical-year saints preserving canonical slugs (`joseph`, `anthony`, `padre-pio`, `therese`, `francis`), normalizes available portraits via `sharp` (falling back to Marian monograms when absent), merges curated prayers/novenas without wiping user progress, and unauthenticated `/prayers/novenas/[slug]` returns HTTP `200` OG metadata + Preview Gate while signed-in readers track 9-day standalone novena progress across Today, Prayers, and Offline sync.

### Resolved Pre-Build Decisions

1. **Custom domain strategy (two-stage approach):**
   - **Stage 1 (Build & Dev — zero delay):** Build and verify locally with `npx supabase start` (using built-in Mailpit for 6-digit registration/reset email verification testing).
   - **Stage 2 (Before external family testing/launch):** Register a clean `.com` or `.app` domain (e.g., `mysaintly.com`, `saintlyapp.com`, or `besaintly.app`) on **Cloudflare Registrar** (~$10–$20/yr, free DNS, same dashboard as Cloudflare Turnstile). Point the apex domain to Vercel and `mail.<domain>` to Resend with SPF/DKIM/DMARC records so 6-digit registration and password-reset codes land cleanly in family members' Primary inboxes.
2. **Initial admin account bootstrap:** Configure initial admin email(s) exclusively via untracked environment config (`INITIAL_ADMIN_EMAILS` in `.env.local` and Vercel env vars — never committed to git or SQL migrations). On registration completion (`completeRegistrationAction`) and verified sign-in (`loginWithPasswordAction` / `/auth/callback`), a server-only `service_role` check idempotently promotes matching verified emails (`email_confirmed_at is not null`) to `role = 'admin'`, so the aunt simply registers through `/register` like everyone else and can be added or rotated anytime via env config.
3. **Existing prototype files:** At the start of Phase 2 scaffolding, move the static prototype files (`index.html`, `css/`, `js/`, `icons/`, `manifest.webmanifest`, `tools/`, `README.md`) into `prototype/` before initializing Next.js at the repository root.

---

## 10. System Design & Performance Architecture (Milestone 8)

### Branching & Side-by-Side Comparison Gate

- **Isolated Development Branch (`perf/system-design`):** `main` stays untouched as the production/baseline branch. All Milestone 8 changes land on `perf/system-design`, one verified phase at a time.
- **Side-by-Side Verification:**
  - **Local:** Run production builds of `main` (port `3000`) and `perf/system-design` (port `3001`) against the same Supabase instance via `git worktree`.
  - **Preview (Vercel):** Push `perf/system-design` (with user approval) for an isolated Vercel Preview URL to compare on real mobile/4G networks before merging to `main`.
- **Backward-Compatible Schema:** Any Milestone 8 SQL additions (`saints_portrait_path_idx`, `saints_updated_at_idx`, `saints.portrait_has_thumb boolean not null default false`, read-only `public.get_catalog_version()` RPC) are strictly additive so `main` continues working without regression.

### Performance Architecture (Phases 0–5)

1. **Phase 0 — Baseline Measurement & Region Alignment:**
   - Measure production (`next build && next start`) TTFB, per-route Auth/DB query counts, RSC payload sizes, font/image transfer sizes, and Core Web Vitals (`LCP <= 2.5s`, `INP <= 200ms`, `CLS <= 0.1`) on `/`, `/saints`, `/prayers`, `/saints/joseph`, and `/favourites`.
   - Explicitly check and record **Vercel Function Region vs. Supabase Database Region** co-location (e.g., `sin1` ↔ `ap-southeast-1`) so cross-region RTT is eliminated.
2. **Phase 1 — Request Deduplication, Prefetch Control & Query Diet:**
   - Wrap `createServerSupabaseClient()`, `getCurrentUser()`, and a unified `getCurrentUserProfile()` in React `cache()` so Layout + Page + Helpers share **1** `auth.getUser()` and **1** `profiles` query within a server render (`middleware.ts` runs in its own invocation and excludes `/api/og/**` and `/offline`).
   - Set `prefetch={false}` on high-cardinality list `<Link>` elements (`SaintsLibraryClient`, `PrayersHubClient`, `FavouriteSaintCard`, `AdminSaintsListClient`, Today's upcoming feasts list) to prevent viewport prefetch Auth storms, while keeping default prefetching on the 4 `TabBar` tabs and Today's hero card.
   - Drop unused full `background` essays from list projections (`/`, `/saints`), eliminate duplicated 11-column saint joins inside `loadPrayersHubData` (joining via a single saints map and paginating `saint_prayers` past PostgREST's 1,000-row cap), and skip `todaySaint` full-table lookup on `/favourites` when the user already has saved saints.
3. **Phase 2 — Two-Tier Read Architecture (`Catalog` vs. `User State`) + Additive Migration:**
   - **Next.js 2 MB Data Cache Ceiling Compliance:** Split `unstable_cache` entries strictly into **lean index keys** (metadata/short excerpts only — zero `background` essays, zero `life[]`, zero prayer `text[]`, zero novena `days` JSONB: `catalog:saints-index`, `catalog:daily-prayers-index`, `catalog:saint-prayers-index`, `catalog:saint-novenas-index`, `catalog:standalone-novenas-index`) and **per-slug detail keys** (`catalog:saint:<slug>`, `catalog:daily-prayer:<slug>`, `catalog:saint-prayer:<saintSlug>:<prayerSlug>`, `catalog:saint-novena:<slug>`, `catalog:standalone-novena:<slug>`), each far below 2 MB, with bounded `300s` TTL and granular tags (`catalog:saints`, `catalog:saint:<slug>`, `catalog:prayers`, `catalog:novenas`).
   - **Auth-Gate & Testability Contract:** Because `unstable_cache` cannot invoke `cookies()`, the server-only cache loader uses `createAdminSupabaseClient()` (`service_role`) with hardcoded `.eq('status', 'published')` (and `saints!inner(status)` `.eq('saints.status', 'published')`), **strictly invoked only after `getCurrentUser()` succeeds on authenticated routes** (never caching drafts or user-private data; never invoked on unauthenticated Sign-In Gates), and falls back cleanly to the caller's authenticated `supabase` client if `SUPABASE_SERVICE_ROLE_KEY` is absent (for unit tests/restricted local envs).
   - **Invalidation:** All `/admin` write actions (`saveSaintAction`, `unpublishSaintAction`, `deleteSaintAction`, `saveDailyPrayerAction`, `unpublishDailyPrayerAction`, `reorderDailyPrayerAction`, `deleteDailyPrayerAction`, `saveStandaloneNovenaAction`, `setStandaloneNovenaStatusAction`, `deleteStandaloneNovenaAction`) call `revalidateTag(...)` alongside `revalidatePath(...)`.
   - **Tier B (Per-User Dynamic State):** `profiles`, `user_favourites`, `user_novena_progress`, and `user_standalone_novena_progress` remain strictly uncached, per-request, and RLS-enforced.
   - **Additive DB Migration:** Add `saints_portrait_path_idx`, `saints_updated_at_idx`, `saints.portrait_has_thumb boolean not null default false`, and read-only `public.get_catalog_version()` RPC returning the latest `updated_at` / counts across published catalog tables.
4. **Phase 3 — Instant Navigation & Optimistic Interactions:**
   - Add matching `loading.tsx` skeletons under `src/app/(reader)/` (`/`, `/saints`, `/saints/[slug]`, `/prayers`, `/favourites`) and configure `experimental.staleTimes.dynamic: 30` in `next.config.ts` (invalidated automatically on Server Action mutations).
   - Switch **Story ↔ Prayers & Novenas** tabs (and bottom `"Prayers and novenas"` CTA) inside `SaintDetailView` via local state + `window.history.replaceState` on normal clicks while keeping `<Link href>` intact for modifier-key clicks, accessibility, and direct `/saints/[slug]/prayers` SSR.
   - Remove redundant client `router.refresh()` calls after Server Actions that already call `revalidatePath`, while verifying immediate `#fav-badge` live synchronization in `TabBar` (via Server Action layout revalidation + optional optimistic badge delta, keeping `e2e/reader-and-novena.spec.ts` green).
   - Make online `NovenaTracker` day toggles optimistic with rollback on failure.
5. **Phase 4 — Throttled Offline Sync & Scoped Warming:**
   - Add `ETag` / `If-None-Match` (`304 Not Modified`) support to `GET /api/offline-pack` backed by `get_catalog_version()` + user progress/favourite state timestamps.
   - **First-Time Offline Readiness Rule:** When IndexedDB has no cached pack yet (`!existingPack`), run initial sync promptly (capped `requestIdleCallback` timeout `<= 2000ms`) so first-time offline reading and `e2e/offline-and-signout.spec.ts` stay reliable; apply a 15–30 min client sync cooldown + `ETag` check on subsequent reloads once a pack exists.
   - Limit eager portrait warming to Today's saint + favourites (instead of 60 full-res portraits) and display `"Syncing offline changes…"` only when flushing real queued offline mutations.
6. **Phase 5 — Font Subsetting, `sharp` Thumbnails (Zero-404 + Cleanup) & Main-Thread Polish:**
   - Bundle `EB Garamond` `latin` + `latin-ext` `.woff2` subsets only (eliminating ~80% of precached Cyrillic/Greek/Vietnamese/legacy `.woff` font bytes).
   - Normalize hero portraits via `sharp` to `<= 960px` (`2×` of the `480px` reader shell) and generate immutable `256px` `<uuid>-thumb.jpg` thumbnails in `saint-portraits`, setting `saints.portrait_has_thumb = true`. Provide an idempotent backfill script (`scripts/backfill-thumbnails.ts`) for existing portraits so `SaintPortrait` ONLY requests `<uuid>-thumb.jpg` when `portraitHasThumb === true` (**zero speculative 404s**). Update `removePortraitIfUnreferenced` and `cleanupOrphanPortraitAction` to delete both `<uuid>.jpg` and `<uuid>-thumb.jpg` so thumbnails never leak as orphans.
   - Pre-normalize search strings once + apply `useDeferredValue` in `SaintsLibraryClient`, `PrayersHubClient`, `AdminSaintsListClient`, and `SaintForm` live preview; remove no-op `backdrop-blur-md` on opaque bars (`TabBar`, `PrayerReader`, `NovenaTracker`).
