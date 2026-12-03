# Confirmed Statement of Intent — SAINTLY

- **Outcome:** Build **SAINTLY**, a calm, Marian-themed Catholic devotional web app where the user's aunt can independently publish curated saints, novenas, and daily prayers via a built-in `/admin` CMS for ~100–500 family members, relatives, friends, and community members — featuring a welcoming responsive **Landing Page** before sign-in, verified **Email + Password** authentication, and **First & Last Name** personalization.
- **User:**
  1. **Curator / Admin (aunt & developer):** Registers through the standard `/register` flow (auto-promoted via `INITIAL_ADMIN_EMAILS`) and creates, previews, and publishes saints, prayers, and novenas from a laptop, iPad, or phone via `/admin`.
  2. **Readers (~100–500 family, relatives, friends, and community members):** Arrive on a clear SAINTLY overview Landing Page (or shared WhatsApp saint/prayer preview), create a verified account with First & Last Name + Password, and return daily to discover the Saint of the Day, pray Morning/Evening prayers and Catholic devotions, search the Saints Library, track 9-day novenas, and save favourites primarily on mobile phones.
- **Why now:** The static prototype (`index.html`, `js/app.js`, `js/data.js`, `css/styles.css`) proved the serene reading experience, and the v1 build established the database, reader, CMS, and offline PWA. Before inviting wider family and community circles, first-time visitors need a clear overview Landing Page before login, accounts need First & Last Name for warm personal greetings, emails must be verified as real and working via a 6-digit code *before* account creation completes, and returning users want familiar Email + Password sign-in that clearly tells unregistered emails to register first.
- **Success:**
  - Signed-out visitors on `/` see a responsive Marian overview of SAINTLY's 4 pillars (*Saint of the Day, Daily Prayers, Saints Library, Nine-Day Novenas*) with **Create Account** (`/register`) and **Sign In** (`/login`) buttons; shared links (`/saints/[slug]`, `/prayers/[slug]`) preserve `< 200 KB` WhatsApp/Messenger/iMessage OG previews and show a saint/prayer preview overview card returning to that exact route after auth.
  - `/register` runs a 3-step guided flow: **(1)** First Name, Last Name & Email (+ Turnstile) -> sends a 6-digit verification code (or prompts `/login` if already registered), **(2)** verifies the 6-digit code in-screen, **(3)** sets Password + Confirm Password with a live 4-rule checklist (`8+ characters, 1 uppercase, 1 lowercase, 1 number` + Show/Hide toggle), auto-promotes `INITIAL_ADMIN_EMAILS`, and signs straight in.
  - `/login` takes Email + Password (+ Turnstile): if the email does not exist (or never finished Step 3 setup), it warmly encourages creating/finishing an account and routes to `/register` with the email pre-filled; if confirmed & configured, it verifies the password and signs in, backed by an in-screen 6-digit **Forgot password?** flow.
  - Each user's `first_name` and `last_name` personalize Today (`"Good morning, [FirstName]"`), the top-right Account initials badge (`"MS"`), and editable Profile Name + collapsible **Change Password** settings on `/account`.
  - The user's aunt can publish a new saint or daily prayer in minutes with a live mobile preview and zero technical plumbing, and visited prayers, saints, and portraits remain readable offline inside churches and hospitals while clearing private user data cleanly on sign-out.
- **Constraint:** Hosting budget is not a blocker (~$25–$65/mo is acceptable for 100–500 users) — optimize for rock-solid reliability (zero auto-pause traps), near-zero ongoing maintenance, WCAG AA accessibility & `>= 44×44px` tap targets for older relatives, strict Email + Password auth with Turnstile bot protection, and strict PostgreSQL RLS privacy.
- **Out of scope:**
  - Full 365-day liturgical calendar or AI auto-generated saint entries.
  - Interactive Rosary bead counters or Liturgy of the Hours engines (devotions are clean readable prayer texts).
  - Any user-to-user interaction (no chat, comments, likes, shared prayer walls, or group novenas).
  - Personal aunt commentary/blog notes (all saint and devotional copy remains timeless and neutral).
  - Push or email reminders (pull-only in v1; revisit opt-in email reminders in v2 if requested).
  - Social/OAuth login providers (Google, Apple, etc.), mandatory special characters (`!@#`) in password rules, personalizing Novena/Favourites section headings, native iOS/Android App Store builds, or multi-column desktop reader layouts (signed-in reader stays cozy `480px`; only the signed-out `/` Landing Page at `960px` and `/admin` at `1120px` use wider desktop layouts).

---

## Brand & Core Offerings

- **Brand identity:** **SAINTLY**
- **Visual palette:** Royal blue (`#0a2a59`), Heavenly gold (`#d6a644`, paired with `#8a6314` for accessible text and `#9e7118` for non-text UI on light surfaces), White (`#ffffff`), and Soft blue (`#8ba9cd`).
- **Four offerings:**
  1. **Saint of the Day:** Discover a different saint every day, with feast days and inspiring stories.
  2. **Daily Prayers:** Morning prayers, evening prayers, and Catholic devotions.
  3. **Saints Library:** Search saints by name, feast day, and patronage.
  4. **Novenas & Devotions:** Explore novenas and prayers for different saints, with personal 9-day progress tracking.

---

## Key Decisions & Trade-offs Log

| Decision | Choice Made | Why (and Alternative Rejected) |
| --- | --- | --- |
| **Landing page & personalization** | Responsive `960px` overview Landing Page on signed-out `/` + preview overview gate on shared links + `first_name`/`last_name` greeting (`"Good morning, [FirstName]"`) & initials badge | First-time visitors understand SAINTLY before registering without breaking WhatsApp link previews on `/saints/[slug]`; First Name greeting and initials badge make daily prayer feel personal while keeping Novena/Favourites labels calm. |
| **Auth model** | Mandatory individual accounts, strictly **Email + Password** (Google OAuth removed): 3-step `/register` (Name & Email -> 6-digit email verification code -> guided 4-rule Password), existence-aware `/login` (hints `/register` with email pre-filled for unregistered/unfinished emails), in-screen 6-digit `/forgot-password`, and `/account` Change Password — all guarded by Cloudflare Turnstile | Verifying the 6-digit email code before password setup guarantees working emails without PKCE cookie splits in iOS PWAs or WhatsApp WebViews; removing Google OAuth prevents password-vs-OAuth account confusion; explicit unregistered-email hints help older family members while Turnstile `siteverify` blocks automated enumeration bots. |
| **Password rules** | Live 4-rule checklist (`8+ chars`, `1 uppercase`, `1 lowercase`, `1 number`) + Confirm Password match + Show/Hide toggle (no special symbol required) | Gives clear, real-time feedback for setting a strong password without frustrating older relatives hunting for `!@#` symbols on phone keyboards. |
| **Catalog size** | ~20–50 curated saints (feast-day priority + daily rotation) | Ensures authentic, reviewed content without forcing 3,285 novena reflections or risky AI scraping for a 365-day calendar. |
| **CMS schema** | Flexible form: only Name, Feast Day, Photo, Story required; Prayers/Novena/Quote optional | Requiring all ~35 fields from `js/data.js` (including CSS focal offsets and hex tints) would burn out a non-technical curator. |
| **Social features** | Zero user-to-user interaction in v1 | Family already chats on WhatsApp/Messenger; social feeds inside prayer apps create clutter and go stale quickly. |
| **Reminders** | Pull-only in v1 (Active Novenas surfaced at top of Today) | iOS Safari blocks Web Push unless manually installed to Home Screen first; surfacing active novenas on Today avoids notification setup failure. |
| **Navigation** | 4 unified tabs (`Today \| Saints \| Prayers \| Favourites`) + top-right Account initials badge / Admin menu | Avoids creating two overlapping "Prayers" and "Devotions" tabs; groups `Daily \| Novenas \| Saint Prayers` cleanly inside `Prayers`. |
| **Infrastructure** | Next.js (App Router) on Vercel + Supabase Pro ($25/mo) + Resend + Cloudflare Turnstile | Eliminates Supabase free-tier 7-day auto-pause trap and delivers daily backups, built-in auth, RLS, image storage, and reliable auth email delivery. |
| **Portrait & OG pipeline** | Server-side `sharp` upload normalization (`HEIC/PNG/WebP/JPEG` -> EXIF-stripped `<uuid>.jpg`) + `< 200 KB` JPEG OG previews | Prevents Satori WebP crashes, strips iPhone EXIF GPS metadata, and guarantees WhatsApp never drops oversized PNG `og:image` previews. |
| **Offline & shared-device safety** | Authenticated offline sync (`IndexedDB` + Serwist HTML/RSC guard) + full wipe on Sign Out | Enables reliable offline prayer reading in church while purging private novena intentions and gated stories on shared family iPads/phones. |
| **WCAG contrast** | Darkened gold (`#8a6314`) text & `#9e7118` UI accents/focus outlines on light; `#d6a644` buttons/accents in midnight-navy dark mode | Pure `#d6a644` on `#ffffff` is only ~2.23:1 contrast; paired light/dark tokens preserve the Marian aesthetic while passing WCAG AA (`>= 4.5:1` text, `>= 3:1` UI). |
