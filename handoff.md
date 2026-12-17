# SAINTLY — Session Handoff

## 1. Read First (Required Documentation Before Any Work)

Before making any edits, spawning `/swarm` workers, or creating commits, read these files in order:

1. `AGENTS.md` — mandatory coding conventions, verification commands (`npm run lint`, `npm run typecheck`, `npm test`, `npm run test:rls`, `npm run test:e2e`, `npm run build`), security invariants, `/swarm` orchestration rules, and review-gate commit + `handoff.md` protocol (including technical repo docs vs. plain-English chat replies).
2. `docs/intent/saintly.md` — confirmed product intent, including the updated **Saint editorial standard** (Original-5 house style, two-tier prayer rule, and major-saint novena policy).
3. `tasks/plan.md` and `tasks/todo.md` — complete Milestones 1–9 roadmap, dependency graph, and Checkpoint 9 completion state.
4. `docs/spec/saintly-v1.md` (**Section 3: Admin CMS Routes & Portrait Pipeline**, **Section 5**, **Section 7**, and **Section 10**) and `docs/deployment-runbook.md`.
5. Canonical content & portrait-sourcing references:
   - `src/lib/saints/wikimedia-portraits.ts` — Wikimedia Commons / Wikidata license allowlist (`PD` > `CC0` > `CC BY` > `CC BY-SA`), scoring, `1280px` raster `thumburl` selection, credit formatting, and review HTML generation.
   - `src/lib/saints/local-portraits.ts` — date-keyed filename matching (`MM-DD.<ext>` / `MM-DD-<slug>.<ext>`) and Zod-validated `credits.json` sidecar lookup (`parsePortraitCreditsManifest`, `lookupPortraitCredit`).
   - `scripts/find-portraits.ts` & `scripts/upsert-saint.ts` — portrait finder CLI (`npm run find:portraits`) and `--no-calendar` / `--update-credits` / `--replace-prayers` upsert CLI.
   - `src/lib/saints/seed-data.ts` — canonical Original-5 saint blueprint (`joseph`, `anthony`, `padre-pio`, `therese`, `francis`).

> **On-Hold / Ignored Workflows:** `.agents/skills/add-saint/SKILL.md` and `tasks/saints-calendar.md` remain **paused and ignored by all agents** until the user explicitly requests reworking the skill calendar workflow. Always pass `--no-calendar` to `npm run sync:portraits` / `npm run upsert:saint` (or `--calendar-file=<scratch>/...`) so `tasks/saints-calendar.md` stays untouched in Git.

---

## 2. Current Project & Review/Git State

- **Active Branch:** `main` (local commits `385695d` and `596637a` ahead of `origin/main` at `1740143` — not pushed yet).
- **Active Phase:** Milestone 9 Complete (Public-Domain Saint Portrait Sourcing & Sync Pipeline) + Content Standard Alignment & Population.
- **Review / Git State:** `Committed & clean locally — ready for next requested work (local commits not yet pushed to origin/main)`:
  - `385695d` — `docs: define SAINTLY saint editorial standard and prayer rules` (`docs/intent/saintly.md`: SAINTLY house editorial standard, two-tier prayer rule, and major-saint novena policy).
  - `596637a` — `feat: add public-domain saint portrait sourcing pipeline and upsert upgrades` (Milestone 9 Tasks 35–37: `src/lib/saints/wikimedia-portraits.ts`, `src/lib/saints/local-portraits.ts`, `scripts/find-portraits.ts`, `scripts/upsert-saint.ts`, `package.json`, `imports/portraits/README.md`, `tests/unit/wikimedia-portraits.test.ts`, and `tests/unit/local-portraits.test.ts`).
  - Tracking commit follows immediately for `tasks/plan.md`, `tasks/todo.md`, and `handoff.md`.
- **Verification Passed (after final edits):**
  - `npm run lint` (`eslint .`) — passed (0 errors).
  - `npm run typecheck` (`tsc --noEmit --incremental false`) — passed.
  - `npm test` (`vitest run`) — passed (30 test files, 242 tests).
  - `npm run build` (`next build`) — passed.
- **Local Supabase (`http://127.0.0.1:54321`) Content & Portrait State:**
  - **38 published saints** (`01-01`, `01-02`, `03-19`, `06-13`, `09-23`, `10-01`, `10-04`, and **all 31 days of December `12-01`–`12-31`**), **38 of 38 with verified shareable `message_quote` (`<= 91` chars), `message_source`, and populated `message_text` (`0` missing)**, **81 `saint_prayers` rows** (`0` `Closing Prayer` / `Composed Prayer`), and **17 `saint_novenas` rows** (5 original + 7 major `12-01`–`12-20` + 2 `12-22` `frances-xavier-cabrini` & `12-25` `nativity-of-the-lord` + 3 `12-26` `stephen`, `12-27` `john-the-apostle`, & `12-30` `holy-family`).
  - **7 December quote additions synced locally & matched 33/33 across scratch payloads:** `12-02` (`bibiana` — Roman Missal Collect, 62c), `12-05` (`sabbas` — Cyril of Scythopolis *Life of Sabas*, 53c), `12-06` (`nicholas` — Byzantine Troparion, 53c), `12-18` (`gatian-of-tours` — Roman Martyrology, 71c), `12-24` (`irmina-of-oeren` — Roman Missal 24 Dec / Luke 1:68, 84c), `12-28` (`holy-innocents` — St. Quodvultdeus Office of Readings, 51c), `12-31` (`sylvester-i` — Nicene Creed / Council of Nicaea 325, 55c).
  - **38 of 38 published saints** have verified `<uuid>.jpg` + `<uuid>-thumb.jpg` portraits in Storage (`saint-portraits`, `portrait_has_thumb = true`, luminance-clamped tints, `missingStorageObjects = 0`):
    - **9 ready local portraits synced with inspected focal points:** `12-03` (`francis-xavier`, `54,30`), `12-04` (`john-damascene`, `48,22`), `12-06` (`nicholas`, `50,24`), `12-09` (`juan-diego`, `33,42`), `12-10` (`our-lady-of-loreto`, `50,20`), `12-11` (`damasus-i`, `47,20`), `12-12` (`our-lady-of-guadalupe`, `42,12`), `12-13` (`lucy`, `48,24`), `12-14` (`john-of-the-cross`, `77,48`).
    - **20 December saints sourced & visually verified from Wikimedia Commons:** `12-01` (`charles-de-foucauld` — c. 1910 portrait, `Public Domain`, `50,12`), `12-02` (`bibiana` — Bernini sculpture, `CC BY 4.0`, `54,42`), `12-05` (`sabbas` — Orthodox icon, `public domain`, `50,26`), `12-15` (`virginia-centurione-bracelli` — oil portrait, `public domain`, `50,24`), `12-16` (`adelaide` — Meissen Cathedral sculpture, `CC BY-SA 3.0`, `52,46`), `12-17` (`john-of-matha` — lithograph, `public domain`, `57,16`), `12-18` (`gatian-of-tours` — stained glass window, `CC BY-SA 3.0`, `50,38`), `12-19` (`anastasius-i` — azulejo tile portrait, `public domain`, `50,24`), `12-20` (`philogonius` — Jacques Callot Met Museum etching, `public domain`, `54,32`), `12-21` (`peter-canisius` — Dominicus Custos 1600 engraving, `public domain`, `52,44`), `12-22` (`frances-xavier-cabrini` — Mother Cabrini portrait, `public domain`, `46,26`), `12-23` (`john-of-kanty` — St. Sylvester Harthofen altarpiece painting, `public domain`, `58,42`), `12-24` (`irmina-of-oeren` — polychrome abbess statue, `CC BY-SA 3.0`, `48,20`), `12-25` (`nativity-of-the-lord` — Federico Barocci *The Nativity* Prado, `public domain`, `62,46`), `12-26` (`stephen` — Carlo Crivelli *St. Stephen from The Demidoff Altarpiece*, `public domain`, `48,30`), `12-27` (`john-the-apostle` — Andreas Ritzos icon of St John the Theologian, `public domain`, `52,28`), `12-28` (`holy-innocents` — Peter Paul Rubens *The Virgin and Child Surrounded by the Holy Innocents* Louvre, `public domain`, `50,36`), `12-29` (`thomas-becket` — Westlake stained-glass window at St Peter’s, Berkhamsted, `CC BY-SA 4.0`, `46,44`), `12-30` (`holy-family` — Julius Frank *Mary and Joseph with the Christ Child*, `public domain`, `52,44`), `12-31` (`sylvester-i` — 8th-century fresco in Santa Maria Antiqua, Rome, `CC BY 3.0`, `50,28`).
  - **Scratch content payloads applied locally:**
    - `C:\Users\Kento\.gemini\antigravity-cli\brain\5c2539ad-616b-4bf7-96c5-28096fef7159\scratch\reworked-22-saints-original-style.json` (`01-01`, `01-02`, `12-01`–`12-20`)
    - `C:\Users\Kento\.gemini\antigravity-cli\brain\b86a9b0c-5e73-48fd-bb44-b5f7ac659ee4\scratch\dec-21-25-saints.json` (`12-21`–`12-25`)
    - `C:\Users\Kento\.gemini\antigravity-cli\brain\b86a9b0c-5e73-48fd-bb44-b5f7ac659ee4\scratch\dec-26-31-saints.json` (`12-26`–`12-31`)
- **Live Supabase (`ap-southeast-1`) State:**
  - Milestone 8 migration applied; neither `reworked-22-saints-original-style.json`, `dec-21-25-saints.json`, `dec-26-31-saints.json`, nor the 29 newly synced December portraits have been pushed to live Supabase yet (`.env.local` stays strictly local).

---

## 3. Where & What to Work On Next

### Pending Review Action
- None — Milestone 9 and editorial updates are committed locally with a clean working tree. Ask for explicit user confirmation before pushing local `main` commits to `origin/main` or syncing local content/portraits to live Supabase (`ap-southeast-1`).

### Queued Content & Portrait Tasks
1. **Optional GitHub push** (only if requested by the user — local commits ahead of `origin/main` at `1740143`).
2. **Optional live Supabase sync** (only if requested, using ephemeral PowerShell `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`, never saved in `.env`/`.env.local`):
   - Upsert `reworked-22-saints-original-style.json`, `dec-21-25-saints.json`, and `dec-26-31-saints.json` with `--replace-prayers --no-calendar`, then run `npm run sync:portraits -- --no-calendar` to upload the 29 local/verified December portraits (`imports/portraits/*` + `credits.json`) to live Storage.
3. **On-demand saint/portrait additions only** — do **not** assume or queue additional calendar dates automatically. Only add saints or portraits for the specific date(s) explicitly requested by the user (using `/swarm` `author` + independent `verifier` workers for content, then `npm run find:portraits` -> visual review -> `--promote` -> `npm run sync:portraits -- --no-calendar` when requested).

### Key Guardrails & Watchouts
- Never queue or add saints/portraits for unspecified calendar dates; wait for the user to name the specific date(s).
- Never commit `imports/portraits/*` (except `README.md`) or `imports/portrait-candidates/*` (both gitignored).
- Always pass `--no-calendar` when running `sync:portraits` or `upsert:saint` while `tasks/saints-calendar.md` and `.agents/skills/add-saint/SKILL.md` are on hold.
- Always pass `--replace-prayers` when updating existing saints whose prayer slugs changed.
- Never use AI-generated portraits, watermarked museum scans, or non-free / `-NC` / `-ND` Wikimedia files; leave saints without acceptable open-licensed artwork on the Marian monogram fallback.
