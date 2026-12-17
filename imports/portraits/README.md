# Local Date-Keyed Saint Portraits (Gitignored)

Drop saint portrait images into this folder to automatically attach them to SAINTLY saints.
All image files placed here are **`.gitignore`d** so third-party artwork is never committed to Git; running `/add-saint` or `npm run sync:portraits` normalizes each image with `sharp` (stripping EXIF/GPS metadata and extracting dark-clamped hero tints) and uploads an immutable `<uuid>.jpg` directly into Supabase Storage (`saint-portraits`).

## Naming Convention

Supported formats: `.jpg`, `.jpeg`, `.png`, `.webp`, `.heic`, `.heif` (up to `15 MB`).

- **Single saint on a feast date (`MM-DD.<ext>`):**
  - `01-01.jpg` -> matches the saint whose feast day is January 1
  - `03-19.png` -> matches March 19
  - `10-04.webp` -> matches October 4
- **Specific saint / co-feast override (`MM-DD-<slug>.<ext>` — checked first):**
  - `01-01-solemnity-of-mary-mother-of-god.jpg`
  - `03-19-joseph.jpg`
  - Use the `MM-DD-<slug>.<ext>` form whenever two or more saints share the same feast day.

## Usage

- **When adding a saint via `/add-saint`:** If a matching image already exists here, it is normalized and attached automatically; otherwise the saint publishes cleanly with the Marian monogram hero.
- **When adding images later:** Drop new images here and run:
  ```bash
  npm run sync:portraits -- --no-calendar
  ```
- **To replace an existing portrait:** Pass `--force` (replaces the uploaded `<uuid>.jpg` and deletes the old orphan from Storage):
  ```bash
  npm run sync:portraits -- --force --no-calendar
  ```

## Sourcing Public-Domain / Open-Licensed Portraits

1. Search and download verified Wikimedia Commons / Wikidata candidates into gitignored `imports/portrait-candidates/`:
   ```bash
   npm run find:portraits -- --month=12 --download
   ```
2. Open `imports/portrait-candidates/review.html` (or inspect downloaded files) to confirm likeness, framing, and license (`Public Domain` / `CC0` > `CC BY` > `CC BY-SA`).
3. Promote approved candidates (with optional focal point `--pos=<slug:x,y>`) into `imports/portraits/` and `imports/portraits/credits.json`:
   ```bash
   npm run find:portraits -- --promote=bibiana:1,john-of-matha:1 --pos=john-of-matha:52,24
   ```
4. Sync promoted portraits (and/or `credits.json` metadata via `--update-credits`) to Supabase:
   ```bash
   npm run sync:portraits -- --no-calendar
   npm run sync:portraits -- --update-credits --no-calendar
   ```

## Optional `credits.json` Sidecar (Gitignored)

Place `imports/portraits/credits.json` (keyed by filename like `12-14.webp` or saint `slug`) to automatically attach `portraitCredit`, `portraitAlt`, `portraitPosX`, and `portraitPosY` during `sync:portraits` or `upsert:saint`.
