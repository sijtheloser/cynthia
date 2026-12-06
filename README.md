# SAINTLY

**SAINTLY** is a calm, Marian-themed Catholic devotional Progressive Web App (PWA) designed for family members, relatives, friends, and community readers — paired with a built-in `/admin` curator studio so saints, daily prayers, and nine-day novenas can be published cleanly from a laptop, iPad, or phone.

---

## What SAINTLY Is All About

Built in a serene **Royal Blue & Heavenly Gold** palette (with Light Mode and Midnight Navy Dark Mode), SAINTLY brings daily Catholic prayer and the lives of the saints into one focused pocket-book reading experience:

- **Saint of the Day (`/`):** Automatically shows the saint for your local date and timezone (prioritizing exact feast days, surfacing co-feast banners when multiple saints share a date, and rotating deterministically across the catalog), alongside a personalized greeting (`"Good morning, [FirstName]"`), a time-aware Morning / Devotion / Evening prayer shortcut, your active novenas, a daily quote, and upcoming feast days.
- **Saints Library (`/saints`):** Search saints instantly by name, subtitle, patronage (e.g., `"lost"`), or feast date (`"March 19"`, `"19 March"`, `"Mar 19"`), and filter by feast month or patronage chips with smooth pagination built for full liturgical-year catalogs.
- **Daily Prayers & Novenas (`/prayers`):** One unified hub organized into three calm views:
  - **Daily:** Traditional public-domain Catholic prayers across *Morning Prayers*, *Evening Prayers*, *Catholic Devotions*, and *Common Prayers*.
  - **Novenas:** Your active nine-day novenas at the top, followed by **General Devotion Novenas** (such as *Sacred Heart of Jesus*, *Holy Spirit*, *Divine Mercy*, *Novena of Surrender*, and *Our Lady of Perpetual Help*) and **Saint Novenas**, each with a `5+4` day tracker and private personal intention.
  - **Saint Prayers:** Traditional and closing prayers grouped by saint.
- **Favourites (`/favourites`):** Synced saved saints with feast-day countdowns and quick links to their story and prayers.
- **Built for Real-World Reading & Privacy:**
  - **Verified Email + Password Accounts:** Mandatory individual accounts with Cloudflare Turnstile protection, 6-digit email verification during registration, and strict PostgreSQL Row-Level Security (RLS) so private novena intentions and favourites stay strictly personal.
  - **Accessible & Senior-Friendly:** WCAG AA contrast in both themes, `>= 44×44px` tap targets (including every novena day circle), and 4-step `A- / A+` text scaling (`--reader-scale`) applied across both prayer texts and saint biographies.
  - **WhatsApp-Ready Sharing:** Shared links (`/saints/[slug]`, `/prayers/[slug]`, `/prayers/novenas/[slug]`) emit `< 200 KB` JPEG Open Graph previews without leaking private/gated content, plus downloadable `1080×1350` Quote Cards for signed-in readers.
  - **Offline Church & Hospital Reading:** Installs to iOS/Android Home Screen via Serwist PWA + `IndexedDB` offline sync (queuing offline favourite and novena day toggles), and wipes all cached private data cleanly on **Sign Out**.

---

## How to Use SAINTLY

### 1. For Readers (Family & Community)

1. **Create Your Account (`/register`):**
   - **Step 1:** Enter your First Name, Last Name, and Email to receive a 6-digit verification code.
   - **Step 2:** Enter the 6-digit code in-screen to confirm your email.
   - **Step 3:** Choose a password using the live 4-rule checklist (`8+ characters`, `1 uppercase`, `1 lowercase`, `1 number`) and sign straight in.
2. **Sign In & Recovery (`/login`, `/forgot-password`):**
   - Returning readers sign in with Email + Password. Unregistered or unfinished emails are guided gently to `/register` with the email pre-filled, and forgotten passwords recover in-screen with a 6-digit email code.
3. **Daily Prayer Routine:**
   - Open **Today (`/`)** for the Saint of the Day, your time-of-day prayer shortcut, and any in-progress novenas.
   - Open **Saints (`/saints`)** to browse or search by patronage, month, or feast day, and tap the heart icon to save saints to **Favourites (`/favourites`)**.
   - Open **Prayers (`/prayers`)** to switch between **Daily**, **Novenas**, and **Saint Prayers**. Tap `A-` / `A+` on any prayer or novena screen to adjust reading size.
4. **Tracking a Nine-Day Novena (`/saints/[slug]/novena` or `/prayers/novenas/[slug]`):**
   - Tap any day circle (`1–9`) to read that day's reflection and tap **I prayed day X** to record progress.
   - Optionally add a **Private Intention** (visible only to your account).
   - Use **Reset days** to restart from Day 1 while keeping your intention, or **Remove novena** to clear the novena from your active list.
5. **Install as a Mobile App & Manage Account (`/account`):**
   - On iPhone Safari (`Share -> Add to Home Screen`) or Android Chrome (`Menu -> Install app`), add SAINTLY to your Home Screen for offline access.
   - Tap your top-right **initials badge** to open `/account`, where you can edit your Name, change your Password, switch Theme (`System | Light | Dark`), set default text size, **Sign Out** (clears all offline caches on shared devices), or permanently delete your account and data.

### 2. For Curators (`/admin`)

1. **Accessing Curator Studio:**
   - Add the curator's email address to the server-only `INITIAL_ADMIN_EMAILS` environment variable (comma-separated).
   - Have the curator register normally through `/register` — their verified account is automatically promoted to `admin`.
   - Tap the top-right initials badge (`/account`) -> **Open Curator Admin** to open `/admin`.
2. **Managing Saints (`/admin/saints`):**
   - Filter existing saints by Month, search query, or **"Missing portrait"**.
   - Click **+ Add Saint** to enter Name, Feast Day, and Story (optional sections include Subtitle/Patronage, Quote, Saint Prayers, 9-Day Novena, and Source URL).
   - **Portraits are recommended but optional:** Upload any `JPEG`, `PNG`, `WebP`, or iPhone `HEIC/HEIF` image (the server strips EXIF/GPS metadata, normalizes to `<uuid>.jpg`, and extracts dark-clamped tints), then tap the saint's face in **`FocalPointPicker`** to frame it. If omitted, SAINTLY renders a clean Marian monogram hero.
   - Preview live on desktop (`>= 960px` split pane) or phone/iPad (`< 960px` sticky `Edit | Live Preview` toggle). Save as **Draft** anytime (hidden from readers) or **Publish** (locks the URL slug so shared links never break).
3. **Managing Daily Prayers & Standalone Novenas (`/admin/prayers`, `/admin/novenas`):**
   - Add, live-preview, reorder, draft, publish, or delete Morning/Evening/Devotion/Common prayers and general 9-day standalone novenas using the same responsive mobile preview workflow. Put stage directions in `(parentheses)` to render them in rubric styling.

### 3. Adding Saints & Date-Keyed Portraits Locally

When populating saints directly from your machine:

- **Date-Keyed Portraits Folder (`imports/portraits/`):**
  - Drop local portrait images (`.jpg`, `.jpeg`, `.png`, `.webp`, `.heic`, `.heif`) into `imports/portraits/` named by feast date — e.g. `01-01.jpg` (or `01-01-<slug>.jpg` when two saints share a feast date). All image files in `imports/` are `.gitignore`d so third-party artwork is never committed to Git. See [imports/portraits/README.md](imports/portraits/README.md) for full naming rules.
  - Attach newly dropped portraits to matching saints anytime:
    ```bash
    npm run sync:portraits
    # Or pass -- --force to replace existing uploaded portraits
    npm run sync:portraits -- --force
    ```
- **Upserting Saints & Verified Online Batches (`/add-saint` & `tasks/saints-calendar.md`):**
  - Use the project skill `/add-saint` ([.agents/skills/add-saint/SKILL.md](.agents/skills/add-saint/SKILL.md)) to paste raw copied saint/feast text, look up a single missing date from vetted primary Catholic sites, or run `/swarm` date-range batches (e.g., `"/swarm invoke add-saint skill for December 1 - 10"`) gated by a dedicated `fact-checker` worker.
  - [tasks/saints-calendar.md](tasks/saints-calendar.md) tracks every date already populated in Supabase (metadata only — zero third-party prose) so runs skip existing dates automatically. Refresh it anytime or run the local CLIs directly:
    ```bash
    npm run upsert:saint -- --file=<path.json> --skip-existing-dates
    npm run sync:calendar
    npm run fetch:saint-source -- --url=<https://...>
    ```

---

## Local Development Setup

### Prerequisites

- Node.js 20+
- Docker Desktop (for local Supabase Postgres, Auth, Storage, and Mailpit)

### Quick Start

```bash
cp .env.example .env.local
npm install
npx supabase start
npx supabase db push --local
npm run seed
npm run dev
```

- **App:** `http://localhost:3000`
- **Local Mailpit (6-digit registration & reset codes):** `http://localhost:54324`
- **Local Supabase Studio:** `http://localhost:54323`

### Verification Commands

```bash
npm run lint         # ESLint (Next.js core-web-vitals + TypeScript)
npm run typecheck    # TypeScript strict typecheck (tsc --noEmit)
npm test             # Vitest unit, component & WCAG contrast suite
npm run test:rls     # PostgreSQL RLS & trigger integration tests (requires local Supabase)
npm run test:e2e     # Playwright end-to-end suite (requires local Supabase)
npm run build        # Production Next.js + Serwist PWA build
```

---

## Project Documentation

- Confirmed intent: [docs/intent/saintly.md](docs/intent/saintly.md)
- Technical specification: [docs/spec/saintly-v1.md](docs/spec/saintly-v1.md)
- Production deployment & curator runbook: [docs/deployment-runbook.md](docs/deployment-runbook.md)
- Implementation plan & task checklist: [tasks/plan.md](tasks/plan.md) · [tasks/todo.md](tasks/todo.md) · [tasks/saints-calendar.md](tasks/saints-calendar.md)
- Local portraits naming guide: [imports/portraits/README.md](imports/portraits/README.md)
- Archived static prototype (read-only): [prototype/README.md](prototype/README.md)
