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

- **Active Branch:** `main` (`origin/main` pushed at `0c36c2f` — includes `385695d`, `596637a`, `dc42073`, `0c36c2f`).
- **Active Phase:** Milestone 9 Complete + January 3–20 Saints & Portraits Approved & Verified Locally (`56/56` portraits attached; awaiting explicit live Supabase sync approval).
- **Review / Git State:** `Committed & pushed` (saints handoff clean; pre-existing uncommitted/untracked files left unstaged: `M next.config.ts`, `M package-lock.json`, `M package.json`, `M src/app/layout.tsx`, `M src/middleware.ts`, `M tests/unit/phase1-dedupe-and-query-diet.test.tsx`, `?? dummy.md`). `tasks/saints-calendar.md` is untouched and `imports/portraits/*` remains gitignored.
- **Verification Passed:**
  - App code suite (verified on `dc42073`, zero `src/` changes made by saint batches): `npm run lint` (0 errors), `npm run typecheck`, `npm test` (30 files, 242 tests), `npm run build`.
  - January 6–20 content & portrait verification: independent fact-checks via live HTTP 200 primary Catholic sources + `SaintPublishSchema` + Original-5 editorial audits + local DB/Storage audit (`publishedSaints = 56`, `withPortrait = 56`, `missingPortraits = 0`, `storageObjects = 113`, `missingStorageObjects = 0`, `totalPrayers = 109`, `forbiddenPrayers = 0`, `totalNovenas = 24`) + `parsePortraitCreditsManifest` (`47` entries valid) + visual inspection of all promoted portraits (`01-06`–`01-20` full + `4:5`/`1:1` crops).
- **Local Supabase (`http://127.0.0.1:54321`) Content & Portrait State:**
  - **56 published saints** (`01-01`–`01-20`, `03-19`, `06-13`, `09-23`, `10-01`, `10-04`, and `12-01`–`12-31`), **109 `saint_prayers` rows** (`0` `Closing Prayer` / `Composed Prayer`), and **24 `saint_novenas` rows**.
  - **56 of 56 published saints** have verified `<uuid>.jpg` + `<uuid>-thumb.jpg` portraits in Storage (`saint-portraits`, `113` objects, `missingPortraits = 0`, `missingStorageObjects = 0`).
  - **January 1–5 status (`01-01`–`01-05` preserved locally):**
    - `01-01` (`solemnity-of-mary`) & `01-02` (`basil-the-great-and-gregory-nazianzen`) — preserved untouched.
    - `01-03` (`most-holy-name-of-jesus`): ICEL Collect + `Prayer`, Phil 2:9 quote (`85c`), 9-day novena, PD portrait `01-03-most-holy-name-of-jesus.jpg` (`4577a8c0-e261-4e91-8d4b-3dff0e59f967.jpg`, pos `50,44`).
    - `01-04` (`elizabeth-ann-seton`): ICEL Collect + `Prayer`, Collected Writings quote (`54c`), 9-day novena, PD portrait `01-04-elizabeth-ann-seton.jpg` (`91c9ed03-37fd-4bba-9d44-20a6b1ba5b21.jpg`, pos `50,20`).
    - `01-05` (`john-neumann`): ICEL Collect + `Prayer`, Spiritual Diary quote (`78c`), 9-day novena, PD portrait `01-05-john-neumann.jpg` (`28c3c370-a845-43a9-893a-01d94bb6135b.jpg`, pos `49,28`).
  - **January 6–10 status (`01-06`–`01-10` complete locally):**
    - `01-06` (`epiphany-of-the-lord` — *The Epiphany of the Lord*, `627cb5e9-69dd-4e86-851e-160e6b6fab9e`, *Solemnity*): ICEL Collect + `Prayer for the Light of Christ`, Mt 2:2 quote (`61c`), 9-day novena (`Novena for the Epiphany of the Lord`), Public Domain portrait `01-06-epiphany-of-the-lord.jpg` (`File:Epifanía Gentile 02.JPG`, Gentile da Fabriano, pos `34,42`, `1d4fb301-d120-4af0-ab00-44bd74d313bf.jpg`, `portrait_has_thumb = true`).
    - `01-07` (`raymond-of-penyafort` — *Saint Raymond of Penyafort*, `f066c134-a9c1-4131-b408-3a84e212f3aa`, *Optional Memorial*): ICEL Collect + `Prayer for Mercy and Freedom of Spirit`, Office of Readings letter quote (`84c`), no novena, `CC BY-SA 4.0` portrait `01-07-raymond-of-penyafort.jpg` (`File:Santa Anastasia (Verona) - Altare di san Raimondo di Peñafort.jpg`, Riccio & Turchi, photo by Didier Descouens, pos `54,64`, `7c18ece4-4359-4d11-aa1a-596edf11e600.jpg`, `portrait_has_thumb = true`).
    - `01-08` (`severinus-of-noricum` — *Saint Severinus of Noricum*, `6a7b34a2-21c1-4293-9d5f-fc6035a13e91`, *Commemoration*): `Prayer for Steadfast Faith and Mercy` (`Prayer`), Ps 150:6 quote (`55c`, matching dying words), no novena, Public Domain portrait `01-08-severinus-of-noricum.jpg` (`File:Severin von Noricum (um 1470).jpg`, Meister von San Severino, pos `46,31`, `97db3e92-fc10-46ec-8003-b878d5848d70.jpg`, `portrait_has_thumb = true`).
    - `01-09` (`adrian-of-canterbury` — *Saint Adrian of Canterbury*, `96e7e7a0-cc19-4c8b-801c-ecd53fa76968`, *Commemoration*): `Prayer for Humble Service and Wisdom` (`Prayer`), Mt 23:11 quote (`44c`), no novena, Public Domain portrait `01-09-adrian-of-canterbury.jpg` (*S. Adrianus Abb. Ord. S. Ben.*, Amandus Liebhaber, O.S.B. / Aegidius Ranbeck, *Calendarium Annale Benedictinum*, 1675 / 1896 ed., p. 42, Getty Research Institute via Internet Archive, pos `52,42`, `2b63be82-b3dd-4d0f-a86a-10b550b8c01c.jpg`, `portrait_has_thumb = true`, tints `#727269` / `#403f3a`, luminances `0.1663` / `0.0495`).
    - `01-10` (`gregory-of-nyssa` — *Saint Gregory of Nyssa*, `95f05f1e-6f17-4ec7-a0e6-730a5f39fbff`, *Commemoration*): `Prayer from “On the Baptism of Christ”` (`Written by Saint Gregory of Nyssa`) + `Prayer for Growth in Holiness` (`Prayer`), *De Beatitudinibus* 6 quote (`77c`), no novena, Public Domain portrait `01-10-gregory-of-nyssa.jpg` (`File:Gregory of Nyssa (Menologion of Basil II).jpg`, c. 985, Vatican Library, pos `50,35`, `a501eacc-d217-4e6c-9af8-bf8037f6e71d.jpg`, `portrait_has_thumb = true`).
  - **January 11–15 status (`01-11`–`01-15` complete locally):**
    - `01-11` (`theodosius-the-cenobiarch` — *Saint Theodosius the Cenobiarch*, `8e6d323e-3266-453c-aacb-f1b856b3d72f`, *Commemoration*): `Prayer for Unity and Care for the Weak` (`Prayer`), Mt 25:40 quote (`73c`), no novena, Public Domain portrait `01-11-theodosius-the-cenobiarch.jpg` (`File:Theodosius the Cenobiarch (mosaic in Nea Moni).jpg`, 11th-c. Byzantine mosaic, pos `50,28`, `1a7c6659-6564-462e-8363-9fd886a119fc.jpg`, `portrait_has_thumb = true`, tints `#7e755c` / `#595851`, L `0.1793` / `0.0970`).
    - `01-12` (`marguerite-bourgeoys` — *Saint Marguerite Bourgeoys*, `65137c5c-759f-4e8d-bfee-91eab389a164`, *Commemoration*): `Prayer for Courageous Service and Teachers` (`Prayer`), Vatican quote (`27c`: “Go, I will not forsake you.”), no novena, Public Domain portrait `01-12-marguerite-bourgeoys.jpg` (`File:Bourgeoys.jpg`, attr. Antoine Plamondon c. 1850–1860, 328×401, pos `50,24`, `a5b5c741-422d-4ae7-8342-997685c5ce69.jpg`, `portrait_has_thumb = true`, tints `#7d3930` / `#401821`, L `0.0750` / `0.0185`).
    - `01-13` (`hilary-of-poitiers` — *Saint Hilary of Poitiers*, `efa850dd-5d5b-4bbb-a34c-1101a393cd44`, *Optional Memorial*): ICEL Collect (`Traditional · Roman Missal`) + `Prayer for Steadfast Faith in the Trinity` (`Written by Saint Hilary of Poitiers`, *De Trinitate* XII, 57) + `Prayer for Courage and Gentle Truth` (`Prayer`), *De Trinitate* IX, 61 quote (`102c`), 9-day novena (`Novena to Saint Hilary of Poitiers`), `CC0` portrait `01-13-hilary-of-poitiers.png` (`File:Hilary of Poitiers.png`, PravoslavnyChristianin, pos `50,12`, `bc5ec250-07f5-47fe-8712-8b2c065914d7.jpg`, `portrait_has_thumb = true`, tints `#72776c` / `#535656`, L `0.1785` / `0.0917`).
    - `01-14` (`felix-of-nola` — *Saint Felix of Nola*, `eb0090c2-e9cf-46eb-9124-8c4984d88f2c`, *Commemoration*): `Prayer for Humility and Trust in God` (`Prayer`), Rom 8:31 quote (`40c`), no novena, `CC BY-SA 3.0` portrait `01-14-felix-of-nola.jpg` (`File:San Felice, Pomigliano.jpg`, silver-gilt statue in priestly vestments, photo by LuigiPomi, pos `54,28`, `57e0062a-78c3-4d99-b5da-bd7678024e46.jpg`, `portrait_has_thumb = true`, tints `#8d705a` / `#725846`, L `0.1799` / `0.1100`).
    - `01-15` (`paul-the-hermit` — *Saint Paul the Hermit*, `62dc6dc9-37d8-4db9-a91c-c30b162343e2`, *Commemoration*): `Prayer for Stillness and Trust in Providence` (`Prayer`), Jerome *Life of Paulus* 10 quote (`56c`), no novena, Public Domain portrait `01-15-paul-the-hermit.jpg` (`File:Dolci Saint Paul the hermit.jpg`, Carlo Dolci, pos `46,16`, `98b486ee-416a-4ed0-b129-1cdad627afdf.jpg`, `portrait_has_thumb = true`, tints `#5e5e57` / `#2c2618`, L `0.1107` / `0.0199`).
  - **January 16–20 status (`01-16`–`01-20` complete locally):**
    - `01-16` (`joseph-vaz` — *Saint Joseph Vaz*, `756dbc44-c0d9-471e-91f0-364f0f7d64bc`, *Commemoration*): `Prayer for Missionary Zeal and Peace` (`Prayer`), Is 52:10 quote (`60c`), no novena, Public Domain portrait `01-16-joseph-vaz.jpg` (`File:Padre José Vaz (BNP Inv. 14496).jpg`, 791×992 cropped inside frame, pos `50,20`, `2ce14676-5708-44b2-81fc-57d8f5bca55b.jpg`, `portrait_has_thumb = true`, tints `#4a2c21` / `#201916`, L `0.0337` / `0.0106`).
    - `01-17` (`anthony-of-egypt` — *Saint Anthony of Egypt*, `e7e94612-c224-4c58-99b0-34b891e6ac12`, *Memorial*): ICEL Collect (`Traditional · Roman Missal`) + `Prayer for Simplicity and Steadfast Faith` (`Prayer`), *Life of Antony* §9 quote (`55c`), 9-day novena (`Novena to Saint Anthony of Egypt`), `CC BY-SA 4.0` portrait `01-17-anthony-of-egypt.jpg` (`File:Jusepe de ribera, sant'antonio abate, 1638 (fondazione de vito).jpg`, photo by Sailko, 870×913 cropped inside frame, pos `52,24`, `fed2b7e8-a6ba-43bc-87d2-99cab08b2730.jpg`, `portrait_has_thumb = true`, tints `#312c1f` / `#0e0d09`, L `0.0255` / `0.0040`).
    - `01-18` (`margaret-of-hungary` — *Saint Margaret of Hungary*, `58f2213d-1b18-44f8-8ac8-82cf8d74cdd5`, *Commemoration*): `Prayer for Fidelity and Humble Service` (`Prayer`), Mt 6:21 quote (`58c`), no novena, Public Domain portrait `01-18-margaret-of-hungary.jpg` (Juan de Borgoña, Museo del Prado detail, 438×835, pos `50,10`, `e2ce6eb2-6577-49d9-8792-65f0912531c4.jpg`, `portrait_has_thumb = true`, tints `#67523a` / `#473a2b`, L `0.0922` / `0.0454`).
    - `01-19` (`macarius-of-egypt` — *Saint Macarius of Egypt*, `d0d57796-083d-4df2-a07c-d95d7076a943`, *Commemoration*): `Prayer for Humility and Simple Prayer` (`Prayer`), *Apophthegmata Patrum* #19 quote (`47c`), no novena, Public Domain portrait `01-19-macarius-of-egypt.jpg` (`File:Spas na Ilyine - Saint Macarius the Great.jpg`, Theophanes the Greek 1378 fresco, 1280×1764, pos `50,24`, `53de7512-b2ed-4a8f-8151-d1b78ac74720.jpg`, `portrait_has_thumb = true`, tints `#93702d` / `#745925`, L `0.1798` / `0.1099`).
    - `01-20` (`sebastian` — *Saint Sebastian*, `aaa168eb-4091-4f49-b20b-501ff5f1f287`, *Optional Memorial*): ICEL Collect (`Traditional · Roman Missal`) + `Prayer for Courage and Steadfast Faith` (`Prayer`), Acts 5:29 quote (`33c`), 9-day novena (`Novena to Saint Sebastian`), Public Domain portrait `01-20-sebastian.jpg` (`File:Carlo Dolci (Italian, 1616-1686), St. Sebastian.jpg`, 764×1024, pos `50,22`, `27a3111b-6415-4f07-ab1b-39cf0657948e.jpg`, `portrait_has_thumb = true`, tints `#4f3c2a` / `#3e3426`, L `0.0506` / `0.0362`).
  - **Scratch content payloads applied locally:**
    - `C:\Users\Kento\.gemini\antigravity\brain\245981ef-d399-4452-b5f3-e66e77ae5295\scratch\jan-16-20-saints.json` (`01-16`–`01-20`; merged from `jan-16-18-saints.json` & `jan-19-20-saints.json`)
    - `C:\Users\Kento\.gemini\antigravity\brain\245981ef-d399-4452-b5f3-e66e77ae5295\scratch\jan-11-15-saints.json` (`01-11`–`01-15`)
    - `C:\Users\Kento\.gemini\antigravity-cli\brain\d8b01879-de09-448f-9fb9-5865a5fbea9f\scratch\jan-06-10-saints.json` (`01-06`–`01-10`)
    - `C:\Users\Kento\.gemini\antigravity-cli\brain\5da8707b-c4aa-4a7a-8689-4541c7f6e103\scratch\jan-03-05-saints.json` (`01-03`–`01-05`)
    - `C:\Users\Kento\.gemini\antigravity-cli\brain\5c2539ad-616b-4bf7-96c5-28096fef7159\scratch\reworked-22-saints-original-style.json` (`01-01`, `01-02`, `12-01`–`12-20`)
    - `C:\Users\Kento\.gemini\antigravity-cli\brain\b86a9b0c-5e73-48fd-bb44-b5f7ac659ee4\scratch\dec-21-25-saints.json` (`12-21`–`12-25`)
    - `C:\Users\Kento\.gemini\antigravity-cli\brain\b86a9b0c-5e73-48fd-bb44-b5f7ac659ee4\scratch\dec-26-31-saints.json` (`12-26`–`12-31`)
- **Live Supabase (`ap-southeast-1`, `https://kmjwxmigogcwtcqukapa.supabase.co`) State:**
  - Currently holds **38 published saints** (`01-01`, `01-02`, `03-19`, `06-13`, `09-23`, `10-01`, `10-04`, `12-01`–`12-31`), **81 `saint_prayers`**, **17 `saint_novenas`**. **January 3–20 (`01-03`–`01-20`) have not yet been synced to live** — awaiting curator review & explicit live sync approval.

---

## 3. Where & What to Work On Next

### Pending Review Action
- Separately review pre-existing uncommitted app/config files (and delete or keep untracked local-only `dummy.md`) before committing them.
- Optional user approval to sync the verified **January 3–20** payloads (`jan-03-05-saints.json`, `jan-06-10-saints.json`, `jan-11-15-saints.json`, and `jan-16-20-saints.json`) + portraits (`01-03`–`01-20`, all 18 verified) to live Supabase (`ap-southeast-1`) using `--skip-existing-dates --replace-prayers --no-calendar`.

### Queued Content & Portrait Tasks
1. **On-demand saint/portrait additions only** — do **not** assume or queue additional calendar dates automatically. Only add saints or portraits for the specific date(s) explicitly requested by the user (using `/swarm` `author` + independent `verifier` workers for content, then `npm run find:portraits` -> visual review -> `--promote` -> `npm run sync:portraits -- --no-calendar` when requested).

### Key Guardrails & Watchouts
- Never queue or add saints/portraits for unspecified calendar dates; wait for the user to name the specific date(s).
- Never commit `imports/portraits/*` (except `README.md`) or `imports/portrait-candidates/*` (both gitignored).
- Always pass `--no-calendar` when running `sync:portraits` or `upsert:saint` while `tasks/saints-calendar.md` and `.agents/skills/add-saint/SKILL.md` are on hold.
- Always pass `--replace-prayers` when updating existing saints whose prayer slugs changed.
- Never use AI-generated portraits, watermarked museum scans, or non-free / `-NC` / `-ND` Wikimedia files; leave saints without acceptable artwork on the Marian monogram fallback.
