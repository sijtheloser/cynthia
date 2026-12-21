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

- **Active Branch:** `main` (`origin/main` pushed at `dc42073` — includes `385695d`, `596637a`, `dc42073`).
- **Active Phase:** Milestone 9 Complete + January 3–10 Saints Added & Verified Locally (`Pending user review & live sync approval`).
- **Review / Git State:** `Pending user review & commit`. Modified: `handoff.md` (updated for Jan 6–10) plus pre-existing uncommitted staging/infra changes untouched by the Jan 6–10 batch (`M README.md`, `M next.config.ts`, `M package.json`, `M src/app/layout.tsx`, `M vercel.json`, `?? .github/`, `?? CONTRIBUTING.md`, `?? scripts/export-to-staging.mjs`, `?? scripts/sync-local-to-remote.ts`, `?? supabase/migrations/20261221020602_grant_table_privileges_for_app_roles.sql`). `tasks/saints-calendar.md` is untouched.
- **Verification Passed:**
  - App code suite (verified on `dc42073`, zero `src/` changes made by saint batches): `npm run lint` (0 errors), `npm run typecheck`, `npm test` (30 files, 242 tests), `npm run build`.
  - January 6–10 content & portrait verification: independent fact-check via live HTTP 200 primary Catholic sources + `SaintPublishSchema` + Original-5 editorial audit + local DB/Storage audit (`missingStorageObjects = 0`, 91 objects) + `parsePortraitCreditsManifest` (`36` entries valid) + visual inspection of all 4 promoted portraits (`01-06`, `01-07`, `01-08`, `01-10`).
- **Local Supabase (`http://127.0.0.1:54321`) Content & Portrait State:**
  - **46 published saints** (`01-01`–`01-10`, `03-19`, `06-13`, `09-23`, `10-01`, `10-04`, and `12-01`–`12-31`), **95 `saint_prayers` rows** (`0` `Closing Prayer` / `Composed Prayer`), and **21 `saint_novenas` rows**.
  - **45 of 46 published saints** have verified `<uuid>.jpg` + `<uuid>-thumb.jpg` portraits in Storage (`saint-portraits`, `91` objects, `missingStorageObjects = 0`); `01-09` (`adrian-of-canterbury`) intentionally uses the **Marian monogram fallback** because Wikimedia Commons had no authentic free-license depiction (rejected Russian St. Adrian of Ondrusov fresco, modern church, and WW2 plaque).
  - **January 1–5 status (`01-01`–`01-05` preserved locally):**
    - `01-01` (`solemnity-of-mary`) & `01-02` (`basil-the-great-and-gregory-nazianzen`) — preserved untouched.
    - `01-03` (`most-holy-name-of-jesus`): ICEL Collect + `Prayer`, Phil 2:9 quote (`85c`), 9-day novena, PD portrait `01-03-most-holy-name-of-jesus.jpg` (`4577a8c0-e261-4e91-8d4b-3dff0e59f967.jpg`, pos `50,44`).
    - `01-04` (`elizabeth-ann-seton`): ICEL Collect + `Prayer`, Collected Writings quote (`54c`), 9-day novena, PD portrait `01-04-elizabeth-ann-seton.jpg` (`91c9ed03-37fd-4bba-9d44-20a6b1ba5b21.jpg`, pos `50,20`).
    - `01-05` (`john-neumann`): ICEL Collect + `Prayer`, Spiritual Diary quote (`78c`), 9-day novena, PD portrait `01-05-john-neumann.jpg` (`28c3c370-a845-43a9-893a-01d94bb6135b.jpg`, pos `49,28`).
  - **January 6–10 status (`01-06`–`01-10` complete locally):**
    - `01-06` (`epiphany-of-the-lord` — *The Epiphany of the Lord*, `627cb5e9-69dd-4e86-851e-160e6b6fab9e`, *Solemnity*): ICEL Collect + `Prayer for the Light of Christ`, Mt 2:2 quote (`61c`), 9-day novena (`Novena for the Epiphany of the Lord`), Public Domain portrait `01-06-epiphany-of-the-lord.jpg` (`File:Epifanía Gentile 02.JPG`, Gentile da Fabriano, pos `34,42`, `1d4fb301-d120-4af0-ab00-44bd74d313bf.jpg`, `portrait_has_thumb = true`).
    - `01-07` (`raymond-of-penyafort` — *Saint Raymond of Penyafort*, `f066c134-a9c1-4131-b408-3a84e212f3aa`, *Optional Memorial*): ICEL Collect + `Prayer for Mercy and Freedom of Spirit`, Office of Readings letter quote (`84c`), no novena, `CC BY-SA 4.0` portrait `01-07-raymond-of-penyafort.jpg` (`File:Santa Anastasia (Verona) - Altare di san Raimondo di Peñafort.jpg`, Riccio & Turchi, photo by Didier Descouens, pos `54,64`, `7c18ece4-4359-4d11-aa1a-596edf11e600.jpg`, `portrait_has_thumb = true`).
    - `01-08` (`severinus-of-noricum` — *Saint Severinus of Noricum*, `6a7b34a2-21c1-4293-9d5f-fc6035a13e91`, *Commemoration*): `Prayer for Steadfast Faith and Mercy` (`Prayer`), Ps 150:6 quote (`55c`, matching dying words), no novena, Public Domain portrait `01-08-severinus-of-noricum.jpg` (`File:Severin von Noricum (um 1470).jpg`, Meister von San Severino, pos `46,31`, `97db3e92-fc10-46ec-8003-b878d5848d70.jpg`, `portrait_has_thumb = true`).
    - `01-09` (`adrian-of-canterbury` — *Saint Adrian of Canterbury*, `96e7e7a0-cc19-4c8b-801c-ecd53fa76968`, *Commemoration*): `Prayer for Humble Service and Wisdom` (`Prayer`), Mt 23:11 quote (`44c`), no novena, **Marian monogram fallback** (`portrait_path = null`, `portrait_has_thumb = false`).
    - `01-10` (`gregory-of-nyssa` — *Saint Gregory of Nyssa*, `95f05f1e-6f17-4ec7-a0e6-730a5f39fbff`, *Commemoration*): `Prayer from “On the Baptism of Christ”` (`Written by Saint Gregory of Nyssa`) + `Prayer for Growth in Holiness` (`Prayer`), *De Beatitudinibus* 6 quote (`77c`), no novena, Public Domain portrait `01-10-gregory-of-nyssa.jpg` (`File:Gregory of Nyssa (Menologion of Basil II).jpg`, c. 985, Vatican Library, pos `50,35`, `a501eacc-d217-4e6c-9af8-bf8037f6e71d.jpg`, `portrait_has_thumb = true`).
  - **Scratch content payloads applied locally:**
    - `C:\Users\Kento\.gemini\antigravity-cli\brain\d8b01879-de09-448f-9fb9-5865a5fbea9f\scratch\jan-06-10-saints.json` (`01-06`–`01-10`)
    - `C:\Users\Kento\.gemini\antigravity-cli\brain\5da8707b-c4aa-4a7a-8689-4541c7f6e103\scratch\jan-03-05-saints.json` (`01-03`–`01-05`)
    - `C:\Users\Kento\.gemini\antigravity-cli\brain\5c2539ad-616b-4bf7-96c5-28096fef7159\scratch\reworked-22-saints-original-style.json` (`01-01`, `01-02`, `12-01`–`12-20`)
    - `C:\Users\Kento\.gemini\antigravity-cli\brain\b86a9b0c-5e73-48fd-bb44-b5f7ac659ee4\scratch\dec-21-25-saints.json` (`12-21`–`12-25`)
    - `C:\Users\Kento\.gemini\antigravity-cli\brain\b86a9b0c-5e73-48fd-bb44-b5f7ac659ee4\scratch\dec-26-31-saints.json` (`12-26`–`12-31`)
- **Live Supabase (`ap-southeast-1`, `https://kmjwxmigogcwtcqukapa.supabase.co`) State:**
  - Currently holds **38 published saints** (`01-01`, `01-02`, `03-19`, `06-13`, `09-23`, `10-01`, `10-04`, `12-01`–`12-31`), **81 `saint_prayers`**, **17 `saint_novenas`**. **January 3–10 (`01-03`–`01-10`) have not yet been synced to live** — awaiting curator review & explicit live sync approval.

---

## 3. Where & What to Work On Next

### Pending Review Action
- User review & commit approval for `handoff.md` (separately review pre-existing uncommitted infra/staging files listed above before committing anything else).
- Optional user approval to sync the verified **January 3–10** payloads (`C:\Users\Kento\.gemini\antigravity-cli\brain\5da8707b-c4aa-4a7a-8689-4541c7f6e103\scratch\jan-03-05-saints.json` and `C:\Users\Kento\.gemini\antigravity-cli\brain\d8b01879-de09-448f-9fb9-5865a5fbea9f\scratch\jan-06-10-saints.json`) + portraits (`01-03`–`01-08`, `01-10`; `01-09` stays monogram) to live Supabase (`ap-southeast-1`) using `--skip-existing-dates --replace-prayers --no-calendar`.

### Queued Content & Portrait Tasks
1. **On-demand saint/portrait additions only** — do **not** assume or queue additional calendar dates automatically. Only add saints or portraits for the specific date(s) explicitly requested by the user (using `/swarm` `author` + independent `verifier` workers for content, then `npm run find:portraits` -> visual review -> `--promote` -> `npm run sync:portraits -- --no-calendar` when requested).

### Key Guardrails & Watchouts
- Never queue or add saints/portraits for unspecified calendar dates; wait for the user to name the specific date(s).
- Never commit `imports/portraits/*` (except `README.md`) or `imports/portrait-candidates/*` (both gitignored).
- Always pass `--no-calendar` when running `sync:portraits` or `upsert:saint` while `tasks/saints-calendar.md` and `.agents/skills/add-saint/SKILL.md` are on hold.
- Always pass `--replace-prayers` when updating existing saints whose prayer slugs changed.
- Never use AI-generated portraits, watermarked museum scans, or non-free / `-NC` / `-ND` Wikimedia files; leave saints without acceptable artwork on the Marian monogram fallback.
