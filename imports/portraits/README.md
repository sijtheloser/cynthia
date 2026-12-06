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
  npm run sync:portraits
  ```
- **To replace an existing portrait:** Pass `--force` (replaces the uploaded `<uuid>.jpg` and deletes the old orphan from Storage):
  ```bash
  npm run sync:portraits -- --force
  ```
