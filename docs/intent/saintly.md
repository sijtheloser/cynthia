# Confirmed Statement of Intent — SAINTLY

- **Outcome:** Build **SAINTLY**, a calm, Marian-themed Catholic devotional web app where the user's aunt can independently publish curated saints, novenas, and daily prayers via a built-in `/admin` CMS for ~100–200 family members, relatives, and friends.
- **User:**
  1. **Curator / Admin (aunt & developer):** Creates, previews, and publishes saints, prayers, and novenas from a laptop, iPad, or phone via `/admin`.
  2. **Readers (~100–200 family, relatives, and friends):** Discover the Saint of the Day, pray Morning/Evening prayers and Catholic devotions, search the Saints Library, track 9-day novenas, and save favourites primarily on mobile phones.
- **Why now:** The static prototype (`index.html`, `js/app.js`, `js/data.js`, `css/styles.css`) proved the serene reading experience, but hardcoded JS data, hotlinked Wikimedia images, `#hash` routes, `localStorage`-only state, missing Daily Prayers, and flat 5-saint lists break down as soon as the library grows to 20–50 saints and gets shared across family chats.
- **Success:**
  - The user's aunt can publish a new saint or daily prayer in minutes with a live mobile preview and zero technical plumbing.
  - Family and friends sign in effortlessly without passwords (via an in-screen 6-digit email code or Google) to sync favourites, active novenas, private prayer intentions, and text size across devices.
  - Shared saint links render rich WhatsApp/Messenger/iMessage previews and 1-tap downloadable Quote Image Cards.
  - Visited prayers, saints, and portraits remain readable offline inside churches and hospitals while clearing private user data cleanly on sign-out.
- **Constraint:** Hosting budget is not a blocker (~$25–$45/mo is acceptable) — optimize for rock-solid reliability (zero auto-pause traps), near-zero ongoing maintenance, accessibility for older relatives, and zero password friction at 100–200 users.
- **Out of scope (v1):**
  - Full 365-day liturgical calendar or AI auto-generated saint entries.
  - Interactive Rosary bead counters or Liturgy of the Hours engines (v1 devotions are clean readable prayer texts).
  - Any user-to-user interaction (no chat, comments, likes, shared prayer walls, or group novenas).
  - Personal aunt commentary/blog notes (all saint and devotional copy remains timeless and neutral).
  - Push or email reminders (pull-only in v1; revisit opt-in email reminders in v2 if requested).
  - Traditional passwords, native iOS/Android App Store builds, or a multi-column desktop reader layout (reader remains cozy pocket-width; only `/admin` uses wide desktop/tablet layout).

---

## Brand & Core Offerings

- **Brand identity:** **SAINTLY**
- **Visual palette:** Royal blue (`#0a2a59`), Heavenly gold (`#d6a644`, paired with `#8a6314` for accessible text on light surfaces), White (`#ffffff`), and Soft blue (`#8ba9cd`).
- **Four offerings:**
  1. **Saint of the Day:** Discover a different saint every day, with feast days and inspiring stories.
  2. **Daily Prayers:** Morning prayers, evening prayers, and Catholic devotions.
  3. **Saints Library:** Search saints by name, feast day, and patronage.
  4. **Novenas & Devotions:** Explore novenas and prayers for different saints, with personal 9-day progress tracking.

---

## Key Decisions & Trade-offs Log

| Decision | Choice Made | Why (and Alternative Rejected) |
| --- | --- | --- |
| **Catalog size** | ~20–50 curated saints (feast-day priority + daily rotation) | Ensures authentic, reviewed content without forcing 3,285 novena reflections or risky AI scraping for a 365-day calendar. |
| **CMS schema** | Flexible form: only Name, Feast Day, Photo, Story required; Prayers/Novena/Quote optional | Requiring all ~35 fields from `js/data.js` (including CSS focal offsets and hex tints) would burn out a non-technical curator. |
| **Auth model** | Mandatory individual accounts, open self-signup, passwordless (in-screen 6-digit Email OTP primary + Google + Turnstile in Supabase Auth) | Requested by the aunt for separate accounts; in-screen 6-digit OTP avoids iOS Home Screen PWA and WhatsApp/Messenger WebView PKCE magic-link cookie breaks, while Supabase-enforced Turnstile blocks direct API abuse. |
| **Social features** | Zero user-to-user interaction in v1 | Family already chats on WhatsApp/Messenger; social feeds inside prayer apps create clutter and go stale quickly. |
| **Reminders** | Pull-only in v1 (Active Novenas surfaced at top of Today) | iOS Safari blocks Web Push unless manually installed to Home Screen first; surfacing active novenas on Today avoids notification setup failure. |
| **Navigation** | 4 unified tabs (`Today \| Saints \| Prayers \| Favourites`) + Account/Admin menu | Avoids creating two overlapping "Prayers" and "Devotions" tabs; groups `Daily \| Novenas \| Saint Prayers` cleanly inside `Prayers`. |
| **Infrastructure** | Next.js (App Router) on Vercel + Supabase Pro ($25/mo) + Resend + Cloudflare Turnstile | Eliminates Supabase free-tier 7-day auto-pause trap and delivers daily backups, built-in auth, RLS, image storage, and reliable auth email delivery. |
| **Portrait & OG pipeline** | Server-side `sharp` upload normalization (`HEIC/PNG/WebP/JPEG` -> EXIF-stripped `<uuid>.jpg`) + `< 200 KB` JPEG OG previews | Prevents Satori WebP crashes, strips iPhone EXIF GPS metadata, and guarantees WhatsApp never drops oversized PNG `og:image` previews. |
| **Offline & shared-device safety** | Authenticated offline sync (`IndexedDB` + Serwist HTML/RSC guard) + full wipe on Sign Out | Enables reliable offline prayer reading in church while purging private novena intentions and gated stories on shared family iPads/phones. |
| **WCAG contrast** | Darkened gold (`#8a6314`) text & `#9e7118` UI accents on light; `#d6a644` buttons/accents in midnight-navy dark mode | Pure `#d6a644` on `#ffffff` is only ~2.26:1 contrast; paired light/dark tokens preserve the Marian aesthetic while staying legible for older readers. |
