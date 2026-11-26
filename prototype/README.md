# My Everyday Saints — prototype

A mobile-first web prototype of a Catholic devotional app. Open it and you see the
Saint of the Day; tap the image to read their story, pray their prayers and novena,
and save them to Favourites.

## Run it

No build step. Either open `index.html` in a browser, or serve the folder so you can
open it on a phone on the same Wi-Fi:

```bash
python -m http.server 5173
```

Then visit `http://localhost:5173` (or `http://<your-computer-ip>:5173` on the phone).
On a phone, use "Add to Home Screen" to launch it full-screen like an app.

## What's in the prototype

| Screen | What it does |
| --- | --- |
| Today (home) | Saint of the Day hero, a quote, shortcuts to pray, and the list of all five saints |
| Saint details | Image, feast day, dates, patronage, short background, life and message |
| Prayers & Novenas | Each saint's prayers, a nine-day novena with a day tracker, and common prayers |
| Favourites | Saved saints, with quick links to read or pray |

Saints included: Joseph (March 19), Anthony of Padua (June 13), Padre Pio (September 23),
Thérèse of Lisieux (October 1), Francis of Assisi (October 4).

**Saint of the Day rule:** on a feast day that saint is shown; on other days the app
rotates through the five. To preview a particular day, add a date to the address,
for example `index.html?date=2026-10-04`.

Favourites, novena progress and reading text size are saved in the browser on the device.

## Files

- `index.html` — page shell and bottom tab bar
- `css/styles.css` — all styling (light and dark themes)
- `js/data.js` — the saints, prayers and novenas (edit content here)
- `js/app.js` — screens, navigation, favourites and novena tracking

## Content notes

- Facts follow <https://mycatholic.life/saints/saints-of-the-liturgical-year/>.
- Biographies and the daily novena reflections were written for this prototype and
  should be reviewed before release. Prayers marked "Traditional" are long-standing texts.
- Images are public-domain works loaded from Wikimedia Commons, so they need an internet
  connection. For a release build, host copies of the images with the app.
