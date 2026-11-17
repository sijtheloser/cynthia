/*
 * My Everyday Saints — prototype app logic
 * Plain JavaScript, no build step. Routing is hash-based so the prototype
 * also works when index.html is opened straight from the file system.
 */
(function () {
  'use strict';

  /* ---------------------------------------------------------------- utils */

  const view = document.getElementById('view');
  const app = document.getElementById('app');
  const toastEl = document.getElementById('toast');
  const favBadge = document.getElementById('fav-badge');

  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (e) {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch (e) {
        /* private mode or storage full — the app still works for this visit */
      }
    }
  };

  const saintById = (id) => SAINTS.find((s) => s.id === id);

  const ICON = {
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    chev: '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/></svg>',
    share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M8 7.5 12 4l4 3.5M6 12v6.5A1.5 1.5 0 0 0 7.5 20h9a1.5 1.5 0 0 0 1.5-1.5V12"/></svg>',
    cross: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M7 9h10"/></svg>',
    book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4.5h10.5A2.5 2.5 0 0 1 18 7v12.5H7.5A2.5 2.5 0 0 1 5 17V4.5Z"/><path d="M5 17a2.5 2.5 0 0 1 2.5-2.5H18"/><path d="M11.5 7.2v4.6M9.6 8.9h3.8"/></svg>',
    candle: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c1.6 1.8 2.2 3 2.2 4.1a2.2 2.2 0 0 1-4.4 0C9.8 6 10.4 4.8 12 3Z"/><path d="M9 12h6v9H9z"/><path d="M12 9.5V12"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
  };

  /* ---------------------------------------------------------------- state */

  let favourites = store.get('mes.favourites', []).filter(saintById);
  let novena = store.get('mes.novena', {});
  let readerStep = store.get('mes.readerStep', 1);
  const SCALES = [0.9, 1, 1.15, 1.3];

  const isFav = (id) => favourites.includes(id);

  function toggleFav(id) {
    const saint = saintById(id);
    if (!saint) return false;
    if (isFav(id)) {
      favourites = favourites.filter((f) => f !== id);
      toast('Removed from Favourites');
    } else {
      favourites = [id, ...favourites];
      toast('Saved to Favourites');
    }
    store.set('mes.favourites', favourites);
    updateBadge();
    return isFav(id);
  }

  function updateBadge() {
    favBadge.hidden = favourites.length === 0;
    favBadge.textContent = favourites.length;
  }

  const novenaDays = (id) => {
    const days = Array.isArray(novena[id]) ? novena[id] : [];
    return Array.from({ length: 9 }, (_, i) => Boolean(days[i]));
  };

  let toastTimer;
  function toast(message) {
    toastEl.textContent = message;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  /* ------------------------------------------------------ saint of the day */

  // "?date=2026-10-04" previews another day — handy for demos and testing.
  function today() {
    const m = /[?&]date=(\d{4})-(\d{2})-(\d{2})/.exec(location.search);
    if (m) {
      const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
      if (!isNaN(d)) return d;
    }
    return new Date();
  }

  function dayOfYear(d) {
    const start = new Date(d.getFullYear(), 0, 0);
    return Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - start) / 86400000);
  }

  // With five saints in the prototype: on a feast day show that saint;
  // on every other day rotate through the five so each day has a saint.
  function saintOfTheDay(d) {
    const feast = SAINTS.find((s) => s.feast.month === d.getMonth() + 1 && s.feast.day === d.getDate());
    if (feast) return { saint: feast, isFeast: true };
    return { saint: SAINTS[dayOfYear(d) % SAINTS.length], isFeast: false };
  }

  function daysUntilFeast(saint, d) {
    const base = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    let next = new Date(d.getFullYear(), saint.feast.month - 1, saint.feast.day);
    if (next < base) next = new Date(d.getFullYear() + 1, saint.feast.month - 1, saint.feast.day);
    return Math.round((next - base) / 86400000);
  }

  function feastCountdown(saint, d) {
    const n = daysUntilFeast(saint, d);
    if (n === 0) return 'Feast day today';
    if (n === 1) return 'Feast day tomorrow';
    return `Feast in ${n} days`;
  }

  /* ------------------------------------------------------------- fragments */

  function portrait(saint, { eager = false } = {}) {
    const initial = saint.name.replace(/^Saint\s+/, '').charAt(0);
    return `
      <div class="portrait" style="--t1:${saint.tint[0]};--t2:${saint.tint[1]}">
        <span class="mono" aria-hidden="true">${esc(initial)}</span>
        <img src="${esc(saint.image.src)}" alt="${esc(saint.image.alt)}"
             style="object-position:${saint.image.position}"
             loading="${eager ? 'eager' : 'lazy'}" decoding="async" referrerpolicy="no-referrer">
      </div>`;
  }

  function wirePortraits(root) {
    root.querySelectorAll('.portrait img').forEach((img) => {
      const show = () => img.classList.add('is-loaded');
      if (img.complete && img.naturalWidth > 0) show();
      else {
        img.addEventListener('load', show, { once: true });
        img.addEventListener('error', () => img.remove(), { once: true });
      }
    });
  }

  function prayerRow(href, title, sub, { novenaFor } = {}) {
    let extra = '';
    if (novenaFor) {
      const days = novenaDays(novenaFor);
      const count = days.filter(Boolean).length;
      extra = `<div class="progress" role="img" aria-label="${count} of 9 days prayed">${days
        .map((on) => `<i class="${on ? 'on' : ''}"></i>`)
        .join('')}</div>`;
    }
    return `
      <li>
        <a class="prayer-row card ${novenaFor ? 'is-novena' : ''}" href="${href}">
          <span class="p-ic">${novenaFor ? ICON.candle : ICON.book}</span>
          <span>
            <h3>${esc(title)}</h3>
            <p>${esc(sub)}</p>
            ${extra}
          </span>
          ${ICON.chev}
        </a>
      </li>`;
  }

  function saintPrayerRows(saint) {
    const count = novenaDays(saint.id).filter(Boolean).length;
    const novenaSub =
      count === 9 ? 'Nine days · completed' : count > 0 ? `Nine days · day ${count + 1} is next` : 'Nine days of prayer';
    return (
      saint.prayers.map((p) => prayerRow(`#/saint/${saint.id}/prayer/${p.id}`, p.title, p.note)).join('') +
      prayerRow(`#/saint/${saint.id}/novena`, saint.novena.title, novenaSub, { novenaFor: saint.id })
    );
  }

  /* --------------------------------------------------------------- screens */

  function homeScreen() {
    const d = today();
    const { saint, isFeast } = saintOfTheDay(d);
    const weekday = d.toLocaleDateString('en-GB', { weekday: 'long' });
    const dateStr = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
    const hour = new Date().getHours();
    const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    const first = saint.name.replace(/^Saint\s+/, '');

    const others = SAINTS.map((s) => {
      const isToday = s.id === saint.id;
      return `
        <li>
          <a class="saint-row card" href="#/saint/${s.id}">
            ${portrait(s)}
            <span>
              <h3>${esc(s.name)}${isFav(s.id) ? `<svg class="row-heart" viewBox="0 0 24 24" role="img" aria-label="In your favourites"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/></svg>` : ''}</h3>
              <p>${isToday ? '<span class="row-flag">Today · </span>' : ''}${esc(s.feast.label)} · ${esc(feastCountdown(s, d))}</p>
            </span>
            ${ICON.chev}
          </a>
        </li>`;
    }).join('');

    return {
      tab: 'home',
      title: 'My Everyday Saints',
      html: `
      <div class="screen">
        <header class="home-top">
          <div class="brand">
            <span class="brand-mark">${ICON.cross}</span>
            <span class="brand-name">My Everyday Saints</span>
          </div>
          <p class="home-date"><b>${esc(weekday)}</b>${esc(dateStr)}</p>
        </header>

        <section class="home-greeting">
          <p class="eyebrow">${greeting}</p>
          <h1>${isFeast ? `Today the Church celebrates ${esc(saint.name)}.` : 'Walk with a saint today.'}</h1>
        </section>

        <a class="hero portrait" href="#/saint/${saint.id}" style="--t1:${saint.tint[0]};--t2:${saint.tint[1]}"
           aria-label="Saint of the Day: ${esc(saint.name)}. Tap to read their story.">
          <span class="mono" aria-hidden="true">${esc(first.charAt(0))}</span>
          <img src="${esc(saint.image.src)}" alt="" style="object-position:${saint.image.position}"
               loading="eager" decoding="async" fetchpriority="high" referrerpolicy="no-referrer">
          <div class="hero-top">
            <span class="hero-label"><i></i>${isFeast ? 'Feast day today' : 'Saint of the Day'}</span>
          </div>
          <div class="hero-body">
            <p class="hero-feast">${esc(saint.rank)} · ${esc(saint.feast.label)}</p>
            <h2 class="hero-name">${esc(saint.name)}</h2>
            <p class="hero-teaser">${esc(saint.teaser)}</p>
            <span class="hero-cta">Read their story ${ICON.arrow}</span>
          </div>
        </a>

        <figure class="quote-card card">
          <p class="eyebrow">A word for today</p>
          <blockquote>“${esc(saint.message.quote)}”</blockquote>
          <cite>${esc(saint.message.source)}</cite>
        </figure>

        <div class="quick">
          <a class="q-pray" href="#/saint/${saint.id}/prayers">
            <span class="q-ic">${ICON.book}</span>
            <b>Pray with ${esc(first)}</b>
            <span>${saint.prayers.length} prayers</span>
          </a>
          <a class="q-novena" href="#/saint/${saint.id}/novena">
            <span class="q-ic">${ICON.candle}</span>
            <b>Novena</b>
            <span>Nine days of prayer</span>
          </a>
        </div>

        <div class="section-head">
          <h2 class="section-title">Meet the saints</h2>
          <small>${SAINTS.length} saints</small>
        </div>
        <ul class="saint-list">${others}</ul>

        <p class="footnote">
          Saint information is drawn from
          <a href="https://mycatholic.life/saints/saints-of-the-liturgical-year/" target="_blank" rel="noopener">My Catholic Life!</a>
          Images are public-domain works via Wikimedia Commons.
        </p>
      </div>`
    };
  }

  function saintScreen(saint, tabName) {
    const fav = isFav(saint.id);
    const isPrayers = tabName === 'prayers';

    const story = `
      <div class="prose" id="panel-story" role="tabpanel" aria-label="Story">
        <h2>Who was ${esc(saint.name)}?</h2>
        <p class="lead">${esc(saint.background)}</p>
        <h2>Their life</h2>
        ${saint.life.map((p) => `<p>${esc(p)}</p>`).join('')}
      </div>

      <figure class="message">
        <p class="eyebrow">Their message</p>
        <blockquote>“${esc(saint.message.quote)}”</blockquote>
        <cite>${esc(saint.message.source)}</cite>
        <p>${esc(saint.message.text)}</p>
      </figure>

      <section class="after-read card">
        <h2>Keep ${esc(saint.name)} close</h2>
        <p>Save this saint to your Favourites and come back whenever you need.</p>
        <button class="btn btn-primary btn-block ${fav ? 'is-saved' : ''}" data-action="fav" data-id="${saint.id}" aria-pressed="${fav}">
          ${ICON.heart}<span data-fav-label>${fav ? 'Saved to Favourites' : 'Save to Favourites'}</span>
        </button>
        <a class="btn btn-outline btn-block" href="#/saint/${saint.id}/prayers">${ICON.book}Prayers and novenas</a>
      </section>

      <p class="credit">
        Image: ${esc(saint.image.credit)}.<br>
        <a href="${esc(saint.sourceUrl)}" target="_blank" rel="noopener">Read the full reflection at My Catholic Life!</a>
      </p>`;

    const prayers = `
      <div id="panel-prayers" role="tabpanel" aria-label="Prayers and novenas">
        <p class="list-label">Prayers</p>
        <ul class="prayer-list">
          ${saint.prayers.map((p) => prayerRow(`#/saint/${saint.id}/prayer/${p.id}`, p.title, p.note)).join('')}
        </ul>
        <p class="list-label">Novena</p>
        <ul class="prayer-list">
          ${(() => {
            const count = novenaDays(saint.id).filter(Boolean).length;
            const sub = count === 9 ? 'Nine days · completed' : count > 0 ? `Nine days · day ${count + 1} is next` : saint.novena.when;
            return prayerRow(`#/saint/${saint.id}/novena`, saint.novena.title, sub, { novenaFor: saint.id });
          })()}
        </ul>
        <p class="list-label">Common prayers</p>
        <ul class="prayer-list">
          ${COMMON_PRAYERS.slice(0, 3).map((p) => prayerRow(`#/prayer/${p.id}`, p.title, p.kind)).join('')}
        </ul>
      </div>`;

    return {
      tab: null,
      title: `${saint.name} · My Everyday Saints`,
      html: `
      <article class="screen">
        <div class="detail-hero">
          ${portrait(saint, { eager: true })}
          <div class="detail-bar">
            <button class="icon-btn" data-action="back" data-fallback="#/" aria-label="Back">${ICON.back}</button>
            <div class="right">
              <button class="icon-btn" data-action="share" data-id="${saint.id}" aria-label="Share ${esc(saint.name)}">${ICON.share}</button>
              <button class="icon-btn ${fav ? 'is-on' : ''}" data-action="fav" data-id="${saint.id}"
                      aria-pressed="${fav}" aria-label="${fav ? 'Remove from Favourites' : 'Save to Favourites'}">${ICON.heart}</button>
            </div>
          </div>
        </div>

        <div class="sheet">
          <header class="detail-head">
            <span class="chip">${esc(saint.rank)} · ${esc(saint.feast.label)}</span>
            <h1>${esc(saint.name)}</h1>
            <p class="sub">${esc(saint.title)}</p>
          </header>

          <dl class="facts card">
            <div><dt>Feast day</dt><dd>${esc(saint.feast.label)}</dd></div>
            <div><dt>Lived</dt><dd>${esc(saint.lived)}</dd></div>
            <div class="wide"><dt>Patron of</dt><dd>${esc(saint.patronOf.join(' · '))}</dd></div>
          </dl>

          <div class="segmented">
            <div class="segmented-inner" role="tablist" aria-label="${esc(saint.name)}">
              <a href="#/saint/${saint.id}" role="tab" aria-selected="${!isPrayers}" data-replace>Story</a>
              <a href="#/saint/${saint.id}/prayers" role="tab" aria-selected="${isPrayers}" data-replace>Prayers &amp; Novenas</a>
            </div>
          </div>

          ${isPrayers ? prayers : story}
        </div>
      </article>`
    };
  }

  function sizeControls() {
    return `
      <div class="size-ctl" role="group" aria-label="Text size">
        <button class="sm" data-action="size" data-dir="-1" aria-label="Smaller text" ${readerStep === 0 ? 'disabled' : ''}>A</button>
        <button class="lg" data-action="size" data-dir="1" aria-label="Larger text" ${readerStep === SCALES.length - 1 ? 'disabled' : ''}>A</button>
      </div>`;
  }

  function paragraphs(lines) {
    return lines
      .map((line) => (/^\(.*\)$/.test(line) || /^Pray /.test(line) ? `<p class="rubric">${esc(line)}</p>` : `<p>${esc(line)}</p>`))
      .join('');
  }

  function prayerScreen(prayer, saint) {
    const fallback = saint ? `#/saint/${saint.id}/prayers` : '#/prayers';
    return {
      tab: null,
      hideTabbar: true,
      title: `${prayer.title} · My Everyday Saints`,
      html: `
      <article class="screen">
        <div class="reader-bar">
          <button class="icon-btn" data-action="back" data-fallback="${fallback}" aria-label="Back">${ICON.back}</button>
          ${sizeControls()}
        </div>
        <header class="reader-head">
          <p class="eyebrow">${esc(saint ? saint.name : 'Common prayer')}</p>
          <h1>${esc(prayer.title)}</h1>
          <p class="by">${esc(prayer.kind)}</p>
          <div class="ornament">${ICON.cross}</div>
        </header>
        <div class="prayer-text">${paragraphs(prayer.text)}</div>
        ${prayer.note ? `<p class="reader-note">${esc(prayer.note)}</p>` : ''}
        <div class="reader-foot">
          ${saint ? `<a class="btn btn-outline btn-block" href="#/saint/${saint.id}/novena">${ICON.candle}Pray the nine-day novena</a>` : ''}
        </div>
      </article>`
    };
  }

  let novenaView = {}; // which day is open, per saint (not persisted)

  function novenaScreen(saint) {
    const days = novenaDays(saint.id);
    const doneCount = days.filter(Boolean).length;
    const firstOpen = days.indexOf(false);
    let current = novenaView[saint.id];
    if (current == null) current = firstOpen === -1 ? 8 : firstOpen;
    const day = saint.novena.days[current];
    const allDone = doneCount === 9;

    return {
      tab: null,
      hideTabbar: true,
      title: `${saint.novena.title} · My Everyday Saints`,
      html: `
      <article class="screen">
        <div class="reader-bar">
          <button class="icon-btn" data-action="back" data-fallback="#/saint/${saint.id}/prayers" aria-label="Back">${ICON.back}</button>
          ${sizeControls()}
        </div>
        <header class="reader-head">
          <p class="eyebrow">Nine days of prayer</p>
          <h1>${esc(saint.novena.title)}</h1>
          <p class="by">${esc(saint.novena.when)}</p>
        </header>

        <div class="days" role="group" aria-label="Novena days">
          ${days
            .map(
              (done, i) => `
            <button class="${done ? 'done' : ''}" data-action="novena-day" data-id="${saint.id}" data-day="${i}"
                    aria-pressed="${i === current}" aria-label="Day ${i + 1}${done ? ', prayed' : ''}">
              ${done && i !== current ? ICON.check : i + 1}
            </button>`
            )
            .join('')}
        </div>

        ${allDone ? `<div class="done-banner"><b>Novena complete</b><span>You prayed all nine days with ${esc(saint.name)}.</span></div>` : ''}

        <section class="day-card card">
          <p class="eyebrow">Day ${current + 1} of 9${days[current] ? ' · prayed' : ''}</p>
          <h2>${esc(day.theme)}</h2>
          <p>${esc(day.text)}</p>
        </section>

        <div class="prayer-text">
          <h2>Novena prayer</h2>
          ${paragraphs(saint.novena.opening)}
          <h2>To finish</h2>
          ${paragraphs(NOVENA_CLOSING)}
          <p>${esc(saint.novena.invocation)}</p>
        </div>

        <div class="reader-foot">
          ${
            days[current]
              ? `<button class="btn btn-outline btn-block" data-action="novena-toggle" data-id="${saint.id}" data-day="${current}">Mark day ${current + 1} as not prayed</button>`
              : `<button class="btn btn-primary btn-block" data-action="novena-toggle" data-id="${saint.id}" data-day="${current}">${ICON.check}I prayed day ${current + 1}</button>`
          }
          ${doneCount > 0 ? `<button class="btn btn-ghost btn-block" data-action="novena-reset" data-id="${saint.id}">Start this novena again</button>` : ''}
        </div>
        <p class="reader-note">${
          days[current] && !allDone && current < 8 ? `Come back tomorrow for day ${current + 2}. ` : ''
        }Your progress is saved on this device.</p>
      </article>`
    };
  }

  function prayersScreen() {
    const d = today();
    const { saint: todays } = saintOfTheDay(d);
    const ordered = [todays, ...SAINTS.filter((s) => s.id !== todays.id)];

    return {
      tab: 'prayers',
      title: 'Prayers and Novenas · My Everyday Saints',
      html: `
      <div class="screen">
        <header class="page-top">
          <p class="eyebrow">Pray with the saints</p>
          <h1>Prayers and Novenas</h1>
          <p>Choose a prayer, or begin a nine-day novena and keep track of each day.</p>
        </header>

        ${ordered
          .map(
            (s) => `
          <section>
            <a class="group-head" href="#/saint/${s.id}/prayers">
              ${portrait(s)}
              <span>
                <h2>${esc(s.name)}</h2>
                <small>${s.id === todays.id ? 'Saint of the Day · ' : ''}${esc(s.feast.label)}</small>
              </span>
            </a>
            <ul class="prayer-list">${saintPrayerRows(s)}</ul>
          </section>`
          )
          .join('')}

        <div class="section-head"><h2 class="section-title">Common prayers</h2></div>
        <ul class="prayer-list">
          ${COMMON_PRAYERS.map((p) => prayerRow(`#/prayer/${p.id}`, p.title, p.kind)).join('')}
        </ul>
      </div>`
    };
  }

  function favouritesScreen() {
    const d = today();
    const saved = favourites.map(saintById).filter(Boolean);
    const { saint: todays } = saintOfTheDay(d);

    const body = saved.length
      ? `<ul class="fav-grid">
          ${saved
            .map(
              (s) => `
            <li class="fav-card card" data-fav-card="${s.id}">
              <a class="fav-main" href="#/saint/${s.id}">
                ${portrait(s)}
                <span class="fav-body">
                  <h2>${esc(s.name)}</h2>
                  <span class="fav-feast">${esc(s.feast.label)} · ${esc(feastCountdown(s, d))}</span>
                  <span class="fav-teaser">${esc(s.teaser)}</span>
                </span>
              </a>
              <button class="icon-btn is-on" data-action="fav" data-id="${s.id}" data-rerender aria-pressed="true"
                      aria-label="Remove ${esc(s.name)} from Favourites">${ICON.heart}</button>
              <div class="fav-actions">
                <a href="#/saint/${s.id}">Read story</a>
                <a href="#/saint/${s.id}/prayers">Pray</a>
              </div>
            </li>`
            )
            .join('')}
        </ul>`
      : `<div class="empty">
          <div class="empty-ic">${ICON.heart}</div>
          <h2>No favourites yet</h2>
          <p>When a saint speaks to you, tap the heart to keep them here.</p>
          <a class="btn btn-primary" href="#/saint/${todays.id}">Meet today’s saint ${ICON.arrow}</a>
        </div>`;

    return {
      tab: 'favourites',
      title: 'Favourites · My Everyday Saints',
      html: `
      <div class="screen">
        <header class="page-top">
          <p class="eyebrow">Your saints</p>
          <h1>Favourites</h1>
          ${saved.length ? `<p>${saved.length} saved ${saved.length === 1 ? 'saint' : 'saints'}. Tap one to read or pray.</p>` : ''}
        </header>
        ${body}
      </div>`
    };
  }

  function notFoundScreen() {
    return {
      tab: null,
      title: 'Not found · My Everyday Saints',
      html: `
      <div class="screen">
        <div class="empty" style="padding-top:90px">
          <div class="empty-ic">${ICON.cross}</div>
          <h2>We couldn’t find that page</h2>
          <p>Let’s go back to today’s saint.</p>
          <a class="btn btn-primary" href="#/">Go to Today</a>
        </div>
      </div>`
    };
  }

  /* ---------------------------------------------------------------- router */

  function resolve(path) {
    const parts = path.split('/').filter(Boolean);
    if (parts.length === 0) return homeScreen();
    if (parts[0] === 'prayers' && parts.length === 1) return prayersScreen();
    if (parts[0] === 'favourites' && parts.length === 1) return favouritesScreen();

    if (parts[0] === 'prayer' && parts.length === 2) {
      const prayer = COMMON_PRAYERS.find((p) => p.id === parts[1]);
      return prayer ? prayerScreen(prayer, null) : notFoundScreen();
    }

    if (parts[0] === 'saint' && parts[1]) {
      const saint = saintById(parts[1]);
      if (!saint) return notFoundScreen();
      if (parts.length === 2) return saintScreen(saint, 'story');
      if (parts.length === 3 && parts[2] === 'prayers') return saintScreen(saint, 'prayers');
      if (parts.length === 3 && parts[2] === 'novena') return novenaScreen(saint);
      if (parts.length === 4 && parts[2] === 'prayer') {
        const prayer = saint.prayers.find((p) => p.id === parts[3]);
        return prayer ? prayerScreen(prayer, saint) : notFoundScreen();
      }
    }
    return notFoundScreen();
  }

  // Screens are addressed by paths in the templates ("/saint/joseph/prayers").
  // In the address bar they become plain hash names ("#saint--joseph--prayers"),
  // which also survive hosts that only pass simple #names through.
  const toHash = (path) => {
    const parts = path.split('/').filter(Boolean);
    return parts.length ? '#' + parts.join('--') : '#today';
  };
  const fromHash = (hash) => {
    let h = String(hash || '').replace(/^#/, '');
    try {
      h = decodeURIComponent(h);
    } catch (e) {
      /* keep the raw value */
    }
    if (!h || h === 'today' || h === '/') return '/';
    if (h.charAt(0) === '/') return h; // older "#/saint/..." style links
    return '/' + h.split('--').join('/');
  };

  let currentRoute = fromHash(location.hash);
  const currentPath = () => currentRoute;
  const scrollMemory = {};
  let lastPath = null;
  let navDepth = 0;
  let selfNavs = 0; // hash changes we made ourselves and have already rendered
  let keepScroll = false;

  // Template links are written as href="#/path"; give each its real hash.
  function wireLinks(root) {
    root.querySelectorAll('a[href^="#/"]').forEach((a) => {
      const path = a.getAttribute('href').slice(1);
      a.dataset.route = path;
      a.setAttribute('href', toHash(path));
    });
  }

  function go(path, { replace = false } = {}) {
    if (lastPath != null) scrollMemory[lastPath] = window.scrollY;
    currentRoute = path;
    const hash = toHash(path);
    if (replace) {
      try {
        history.replaceState(null, '', hash);
      } catch (e) {
        /* some embedded viewers refuse this; the screen still changes */
      }
    } else {
      navDepth += 1;
      if (location.hash !== hash) {
        selfNavs += 1;
        try {
          location.hash = hash;
        } catch (e) {
          selfNavs -= 1;
        }
      }
    }
  }

  function render({ restore = false } = {}) {
    const path = currentPath();
    // Leaving a novena forgets which day was open, so the next visit
    // starts on the first day that hasn't been prayed yet.
    if (!/\/novena$/.test(path)) novenaView = {};
    const screen = resolve(path);

    view.innerHTML = screen.html;
    document.title = screen.title;
    app.classList.toggle('no-tabbar', Boolean(screen.hideTabbar));
    document.documentElement.style.setProperty('--reader-scale', SCALES[readerStep]);

    document.querySelectorAll('.tab').forEach((tab) => {
      if (tab.dataset.tab === screen.tab) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    });

    wireLinks(view);
    wirePortraits(view);
    updateBadge();

    if (keepScroll) {
      keepScroll = false;
    } else if (restore && scrollMemory[path] != null) {
      window.scrollTo(0, scrollMemory[path]);
    } else {
      window.scrollTo(0, 0);
    }
    lastPath = path;
  }

  // Re-render the current screen in place (after a state change) without
  // replaying the entrance animation or losing the scroll position.
  function refresh() {
    const y = window.scrollY;
    keepScroll = true;
    render();
    const screen = view.querySelector('.screen');
    if (screen) screen.style.animation = 'none';
    window.scrollTo(0, y);
  }

  // Fires for our own navigations (already rendered) and for the browser's
  // Back / Forward buttons, which is the case handled here.
  window.addEventListener('hashchange', () => {
    if (selfNavs > 0) {
      selfNavs -= 1;
      return;
    }
    if (lastPath != null) scrollMemory[lastPath] = window.scrollY;
    currentRoute = fromHash(location.hash);
    navDepth = Math.max(0, navDepth - 1);
    render({ restore: true });
  });

  /* ---------------------------------------------------------------- events */

  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-route]');
    if (link) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const target = link.dataset.route;
      if (target === currentPath()) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (link.hasAttribute('data-replace')) {
        // Story / Prayers switch: swap in place so Back still leaves the saint.
        // The segmented bar is sticky, so measure its resting place from the
        // (non-sticky) facts card just above it.
        const restingTop = () => {
          const facts = document.querySelector('.facts');
          return facts ? facts.getBoundingClientRect().bottom + window.scrollY + 22 : 0;
        };
        const wasPast = window.scrollY > restingTop();
        go(target, { replace: true });
        keepScroll = true;
        render();
        const screen = view.querySelector('.screen');
        if (screen) screen.style.animation = 'none';
        if (wasPast) window.scrollTo(0, restingTop());
        return;
      }
      go(target);
      render();
      view.focus({ preventScroll: true });
      return;
    }

    const button = event.target.closest('[data-action]');
    if (!button) return;
    const { action, id } = button.dataset;

    if (action === 'back') {
      if (navDepth > 0) {
        history.back();
      } else {
        // Opened directly on this screen: go up one level instead.
        go((button.dataset.fallback || '#/').slice(1), { replace: true });
        render();
      }
      return;
    }

    if (action === 'fav') {
      const nowFav = toggleFav(id);
      if (button.hasAttribute('data-rerender')) {
        refresh();
        return;
      }
      document.querySelectorAll(`[data-action="fav"][data-id="${id}"]`).forEach((el) => {
        el.setAttribute('aria-pressed', String(nowFav));
        if (el.classList.contains('icon-btn')) {
          el.classList.toggle('is-on', nowFav);
          el.setAttribute('aria-label', nowFav ? 'Remove from Favourites' : 'Save to Favourites');
          el.classList.remove('pop');
          void el.offsetWidth;
          if (nowFav) el.classList.add('pop');
        } else {
          el.classList.toggle('is-saved', nowFav);
          const label = el.querySelector('[data-fav-label]');
          if (label) label.textContent = nowFav ? 'Saved to Favourites' : 'Save to Favourites';
        }
      });
      return;
    }

    if (action === 'share') {
      const saint = saintById(id);
      let framed = true;
      try {
        framed = window.top !== window.self;
      } catch (e) {
        /* cross-origin frame: treat as embedded */
      }
      const text = `${saint.name} — “${saint.message.quote}” (${saint.message.source})`;
      // Inside an embedded viewer the page address isn't a link people can use.
      const url = framed ? '' : location.href.split('#')[0] + toHash(`/saint/${id}`);
      const copy = () => {
        const unavailable = () => toast('Sharing isn’t available here');
        if (!navigator.clipboard || !navigator.clipboard.writeText) return unavailable();
        navigator.clipboard.writeText(url ? `${text} ${url}` : text).then(() => toast('Copied, ready to paste'), unavailable);
      };
      if (navigator.share) {
        const data = url ? { title: saint.name, text, url } : { title: saint.name, text };
        navigator.share(data).catch((err) => {
          if (!err || err.name !== 'AbortError') copy();
        });
      } else {
        copy();
      }
      return;
    }

    if (action === 'size') {
      readerStep = Math.min(SCALES.length - 1, Math.max(0, readerStep + Number(button.dataset.dir)));
      store.set('mes.readerStep', readerStep);
      refresh();
      return;
    }

    if (action === 'novena-day') {
      novenaView[id] = Number(button.dataset.day);
      refresh();
      return;
    }

    if (action === 'novena-toggle') {
      const dayIndex = Number(button.dataset.day);
      const days = novenaDays(id);
      days[dayIndex] = !days[dayIndex];
      novena[id] = days;
      novenaView[id] = dayIndex; // stay on the day just prayed
      store.set('mes.novena', novena);
      if (days[dayIndex]) {
        const count = days.filter(Boolean).length;
        toast(count === 9 ? 'Novena complete. Thanks be to God.' : `Day ${dayIndex + 1} prayed · ${9 - count} to go`);
      }
      refresh();
      return;
    }

    if (action === 'novena-reset') {
      delete novena[id];
      delete novenaView[id];
      store.set('mes.novena', novena);
      toast('Novena reset to day 1');
      refresh();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  /* ----------------------------------------------------------------- start */

  wireLinks(document);
  render();
})();
