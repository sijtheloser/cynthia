# SAINTLY — Liturgical Calendar Ledger (Metadata Only)

> **STATUS: ON HOLD / IGNORED BY ALL AGENTS** — Do **not** read, rely on, or update this file (or run `/add-saint` / `sync:calendar`) until the user explicitly requests reworking the skill calendar workflow.

> Auto-synced from Supabase by `scripts/upsert-saint.ts` (`npm run sync:calendar`).
> Stores **metadata only** (date, saint name, slug, status, portrait/prayer/novena flags, and source URL) — never third-party biographies or prayer prose.
> `/add-saint` and `/swarm` read this ledger first to skip dates that already exist in Supabase.

## Coverage Summary

- **Unique calendar dates populated:** 22 / 366
- **Total saint entries:** 22 (22 published, 0 draft)
- **Missing portraits (Marian monogram fallback):** 13
- **Last synced:** 2026-12-06T21:23:35.430Z

## Monthly Coverage

| Month | Populated Dates | Saints |
| --- | ---: | ---: |
| January | 2 / 31 | 2 |
| February | 0 / 29 | 0 |
| March | 1 / 31 | 1 |
| April | 0 / 30 | 0 |
| May | 0 / 31 | 0 |
| June | 1 / 30 | 1 |
| July | 0 / 31 | 0 |
| August | 0 / 31 | 0 |
| September | 1 / 30 | 1 |
| October | 2 / 31 | 2 |
| November | 0 / 30 | 0 |
| December | 15 / 31 | 15 |

## Populated Dates

### January

| Date | Saint | Slug | Status | Portrait | Prayers | Novena | Source |
| --- | --- | --- | --- | --- | ---: | --- | --- |
| 01-01 | Solemnity of Mary, Mother of God | `solemnity-of-mary` | published | Uploaded | 1 | No | https://mycatholic.life/saints/saints-of-the-liturgical-year/ |
| 01-02 | Saints Basil the Great and Gregory Nazianzen | `basil-the-great-and-gregory-nazianzen` | published | Uploaded | 1 | No | https://mycatholic.life/saints/saints-of-the-liturgical-year/ |

### March

| Date | Saint | Slug | Status | Portrait | Prayers | Novena | Source |
| --- | --- | --- | --- | --- | ---: | --- | --- |
| 03-19 | Saint Joseph | `joseph` | published | Uploaded | 2 | Yes | https://mycatholic.life/saints/saints-of-the-liturgical-year/march-19-saint-joseph-husband-of-the-blessed-virgin-mary/ |

### June

| Date | Saint | Slug | Status | Portrait | Prayers | Novena | Source |
| --- | --- | --- | --- | --- | ---: | --- | --- |
| 06-13 | Saint Anthony of Padua | `anthony` | published | Uploaded | 2 | Yes | https://mycatholic.life/saints/saints-of-the-liturgical-year/june-13--st-antony-of-padua |

### September

| Date | Saint | Slug | Status | Portrait | Prayers | Novena | Source |
| --- | --- | --- | --- | --- | ---: | --- | --- |
| 09-23 | Saint Padre Pio | `padre-pio` | published | Uploaded | 3 | Yes | https://mycatholic.life/saints/saints-of-the-liturgical-year/september-23---st-pio-of-pietrelcina-padre-pio-priest |

### October

| Date | Saint | Slug | Status | Portrait | Prayers | Novena | Source |
| --- | --- | --- | --- | --- | ---: | --- | --- |
| 10-01 | Saint Thérèse of Lisieux | `therese` | published | Uploaded | 2 | Yes | https://mycatholic.life/saints/saints-of-the-liturgical-year/october-1---st-therese-of-lisieux-religious-and-doctor-of-the-church |
| 10-04 | Saint Francis of Assisi | `francis` | published | Uploaded | 3 | Yes | https://mycatholic.life/saints/saints-of-the-liturgical-year/october-4--st-francis-of-assisi |

### December

| Date | Saint | Slug | Status | Portrait | Prayers | Novena | Source |
| --- | --- | --- | --- | --- | ---: | --- | --- |
| 12-01 | Saint Charles de Foucauld | `charles-de-foucauld` | published | Monogram | 1 | No | https://www.vaticannews.va/en/saints/12/01/saint-charles-de-foucauld.html |
| 12-02 | Saint Bibiana | `bibiana` | published | Monogram | 1 | No | https://www.catholic.org/saints/saint.php?saint_id=168 |
| 12-03 | Saint Francis Xavier | `francis-xavier` | published | Monogram | 1 | No | https://www.vaticannews.va/en/saints/12/03/st--francis--saverio--jesuit---apostle-of-the-indies--patron-of-.html |
| 12-04 | Saint John Damascene | `john-damascene` | published | Monogram | 1 | No | https://www.catholicculture.org/culture/liturgicalyear/calendar/day.cfm?date=2025-12-04 |
| 12-05 | Saint Sabbas | `sabbas` | published | Monogram | 1 | No | https://www.catholicculture.org/culture/liturgicalyear/calendar/day.cfm?date=2025-12-05 |
| 12-06 | Saint Nicholas | `nicholas` | published | Monogram | 1 | No | https://www.catholicculture.org/culture/liturgicalyear/calendar/day.cfm?date=2025-12-06 |
| 12-07 | Saint Ambrose | `ambrose` | published | Uploaded | 1 | No | https://www.vaticannews.va/en/saints/12/07/st--ambrose--bishop-of-milan-and-doctor-of-the-church.html |
| 12-08 | Immaculate Conception of the Blessed Virgin Mary | `immaculate-conception-of-the-blessed-virgin-mary` | published | Uploaded | 1 | No | https://mycatholic.life/saints/saints-of-the-liturgical-year/ |
| 12-09 | Saint Juan Diego Cuauhtlatoatzin | `juan-diego` | published | Monogram | 1 | No | https://www.catholicculture.org/culture/liturgicalyear/calendar/day.cfm?date=2025-12-09 |
| 12-10 | Our Lady of Loreto | `our-lady-of-loreto` | published | Monogram | 2 | No | https://press.vatican.va/content/salastampa/en/bollettino/pubblico/2019/10/31/191031e.html |
| 12-11 | Saint Damasus I | `damasus-i` | published | Monogram | 1 | No | https://www.catholicculture.org/culture/liturgicalyear/calendar/day.cfm?date=2025-12-11 |
| 12-12 | Our Lady of Guadalupe | `our-lady-of-guadalupe` | published | Monogram | 1 | Yes | https://www.vaticannews.va/en/saints/12/12/b--mary-virgin-of--guadalupe.html |
| 12-13 | Saint Lucy | `lucy` | published | Monogram | 1 | No | https://www.vaticannews.va/en/saints/12/13/st--lucy--virgin-and-martyr-of--syracuse.html |
| 12-14 | Saint John of the Cross | `john-of-the-cross` | published | Monogram | 2 | No | https://www.catholicculture.org/culture/liturgicalyear/calendar/day.cfm?date=2026-12-14 |
| 12-15 | Saint Virginia Centurione Bracelli | `virginia-centurione-bracelli` | published | Monogram | 0 | No | https://www.catholicculture.org/culture/liturgicalyear/calendar/day.cfm?date=2026-12-15 |
