// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import {
  CANONICAL_SAINT_SLUG_ALIASES,
  decodeHtmlEntities,
  detectAntiBotChallenge,
  parseImportFileRecords,
  parseLiturgicalIndexHtml,
  parseSaintPageHtml,
  resolveCanonicalSaintSlug,
  stripHtmlTags,
} from '@/lib/saints/mycatholic-parser';

describe('mycatholic-parser canonical slugs & HTML helpers', () => {
  it('preserves canonical slugs for the five bundled seed saints and major curated aliases', () => {
    expect(CANONICAL_SAINT_SLUG_ALIASES['joseph-husband-of-mary']).toBe('joseph');
    expect(CANONICAL_SAINT_SLUG_ALIASES['anthony-of-padua']).toBe('anthony');
    expect(CANONICAL_SAINT_SLUG_ALIASES['pio-of-pietrelcina']).toBe('padre-pio');
    expect(CANONICAL_SAINT_SLUG_ALIASES['therese-of-lisieux']).toBe('therese');
    expect(CANONICAL_SAINT_SLUG_ALIASES['francis-of-assisi']).toBe('francis');

    expect(
      resolveCanonicalSaintSlug('March 19: Saint Joseph, Husband of the Blessed Virgin Mary — Solemnity'),
    ).toBe('joseph');
    expect(resolveCanonicalSaintSlug('St. Anthony of Padua — Memorial')).toBe('anthony');
    expect(resolveCanonicalSaintSlug('Saint Pio of Pietrelcina (Padre Pio)')).toBe('padre-pio');
    expect(
      resolveCanonicalSaintSlug('October 1: St. Thérèse of the Child Jesus and the Holy Face'),
    ).toBe('therese');
    expect(resolveCanonicalSaintSlug('Saint Francis of Assisi')).toBe('francis');

    // Curated aliases & fallback stripping
    expect(resolveCanonicalSaintSlug('Saints Simon and Jude, Apostles — Feast')).toBe('jude-thaddeus');
    expect(resolveCanonicalSaintSlug('Our Lady of Guadalupe — Feast')).toBe('our-lady-of-guadalupe');
    expect(resolveCanonicalSaintSlug('St. Hildegard of Bingen — Optional Memorial')).toBe(
      'hildegard-of-bingen',
    );
  });

  it('decodes named, decimal, and hex HTML entities and strips script/style noise', () => {
    expect(
      decodeHtmlEntities('St. Th&eacute;r&egrave;se&#8212;a &ldquo;Little Way&rdquo; &#x2019;s gift &amp; grace'),
    ).toBe('St. Thérèse—a “Little Way” ’s gift & grace');

    const stripped = stripHtmlTags(
      '<!-- comment --><style>.hidden{display:none}</style><p>Hello&nbsp;<strong>world</strong><br/>Second line</p><script>alert(1)</script>',
    );
    expect(stripped).toBe('Hello world\nSecond line');
  });
});

describe('parseLiturgicalIndexHtml', () => {
  it('extracts sorted month/day/title/url entries and filters non-saint or duplicate links', () => {
    const html = `
      <!doctype html>
      <html>
        <body>
          <main>
            <nav>
              <a href="/saints/saints-of-the-liturgical-year/">All Saints</a>
              <a href="/saints/category/martyrs/">Martyrs Category</a>
              <a href="/saints/tag/doctors/">Doctors Tag</a>
              <a href="/wp-content/uploads/guide.pdf">Download Guide</a>
              <a href="#october">Jump to October</a>
              <a href="mailto:hello@example.org">Email</a>
            </nav>

            <h2>October</h2>
            <ul>
              <li><a href="/saints/saints-of-the-liturgical-year/october-4-saint-francis-of-assisi/">October 4: Saint Francis of Assisi</a></li>
              <li><a href="/saints/saints-of-the-liturgical-year/october-1-saint-therese/">Saint Th&eacute;r&egrave;se of Lisieux</a></li>
              <li><a href="https://mycatholic.life/saints/saints-of-the-liturgical-year/october-4-saint-francis-of-assisi#top">October 4: Saint Francis of Assisi</a></li>
            </ul>

            <h2>March</h2>
            <ul>
              <li><a href="/saints/saints-of-the-liturgical-year/march-19-saint-joseph/">19 — Saint Joseph, Husband of Mary</a></li>
              <li><a href="/saints/03-17-saint-patrick/">Saint Patrick</a></li>
            </ul>
          </main>
        </body>
      </html>
    `;

    const entries = parseLiturgicalIndexHtml(html);

    expect(entries).toEqual([
      {
        month: 3,
        day: 17,
        title: 'Saint Patrick',
        url: 'https://mycatholic.life/saints/03-17-saint-patrick/',
      },
      {
        month: 3,
        day: 19,
        title: 'Saint Joseph, Husband of Mary',
        url: 'https://mycatholic.life/saints/saints-of-the-liturgical-year/march-19-saint-joseph/',
      },
      {
        month: 10,
        day: 1,
        title: 'Saint Thérèse of Lisieux',
        url: 'https://mycatholic.life/saints/saints-of-the-liturgical-year/october-1-saint-therese/',
      },
      {
        month: 10,
        day: 4,
        title: 'Saint Francis of Assisi',
        url: 'https://mycatholic.life/saints/saints-of-the-liturgical-year/october-4-saint-francis-of-assisi/',
      },
    ]);
  });
});

describe('parseSaintPageHtml', () => {
  it('extracts structured saint metadata, narrative, quote, closing prayer, and portrait URL', () => {
    const html = `
      <!doctype html>
      <html>
        <head>
          <title>March 19: Saint Joseph, Husband of Mary — Solemnity | My Catholic Life!</title>
          <meta property="og:description" content="Saint Joseph guarded Jesus and Mary with quiet faith and humble labour." />
          <meta property="og:image" content="https://mycatholic.life/wp-content/uploads/og-fallback.jpg" />
        </head>
        <body>
          <nav><a href="/">Home</a></nav>
          <article>
            <h1>March 19: Saint Joseph, Husband of Mary &mdash; Solemnity</h1>
            <div class="entry-content">
              <img src="https://mycatholic.life/wp-content/uploads/site-logo.png" alt="Logo" />
              <img data-lazy-src="/wp-content/uploads/saint-joseph-portrait.jpg" alt="Saint Joseph" />
              <p>Feast Day: March 19</p>
              <p>Lived: First century</p>
              <p>Patron of: Fathers, workers, and the Universal Church.</p>
              <p>Canonized: Pre-Congregation.</p>
              <p>Joseph of Nazareth was a righteous carpenter descended from the house of David&rsquo;s lineage.</p>
              <p>When the angel appeared to him in a dream, he welcomed Mary and protected the Christ Child in Egypt.</p>
              <blockquote>
                &ldquo;Do not be afraid to take Mary your wife into your home.&rdquo;
                <cite>Matthew 1:20</cite>
              </blockquote>
              <p>He taught Jesus the craft of carpentry in hidden faithfulness at Nazareth.</p>
              <h2>Closing Prayer</h2>
              <p>Saint Joseph, faithful guardian of the Redeemer, watch over our families.</p>
              <p>Pray for us today and always. Amen.</p>
              <p>Source: Liturgical archive</p>
              <p>Share this</p>
              <p>My Catholic Life!</p>
            </div>
            <footer class="entry-footer"><p>Copyright 2026</p></footer>
          </article>
        </body>
      </html>
    `;

    const parsed = parseSaintPageHtml(html, {
      url: 'https://mycatholic.life/saints/saints-of-the-liturgical-year/march-19-saint-joseph/',
    });

    expect(parsed).toEqual({
      name: 'Saint Joseph',
      slug: 'joseph',
      feastMonth: 3,
      feastDay: 19,
      rank: 'Solemnity',
      subtitle: 'Husband of Mary',
      lived: 'First century',
      patronOf: ['Fathers', 'Workers', 'The Universal Church'],
      honours: 'Canonized: Pre-Congregation',
      teaser: 'Saint Joseph guarded Jesus and Mary with quiet faith and humble labour.',
      background:
        'Joseph of Nazareth was a righteous carpenter descended from the house of David’s lineage.',
      life: [
        'When the angel appeared to him in a dream, he welcomed Mary and protected the Christ Child in Egypt.',
        'He taught Jesus the craft of carpentry in hidden faithfulness at Nazareth.',
      ],
      messageQuote: 'Do not be afraid to take Mary your wife into your home.',
      messageSource: 'Matthew 1:20',
      closingPrayer: {
        slug: 'closing-prayer',
        title: 'Prayer to Saint Joseph',
        kind: 'Closing Prayer',
        note: 'Closing prayer from the liturgical biography.',
        text: [
          'Saint Joseph, faithful guardian of the Redeemer, watch over our families.',
          'Pray for us today and always. Amen.',
        ],
      },
      portraitUrl: 'https://mycatholic.life/wp-content/uploads/saint-joseph-portrait.jpg',
      sourceUrl:
        'https://mycatholic.life/saints/saints-of-the-liturgical-year/march-19-saint-joseph/',
    });
  });

  it('handles inline years, em-dash quote attribution, single-paragraph splitting, and trailing Amen prayers', () => {
    const html = `
      <html>
        <body>
          <main>
            <h1>Saint Clare of Assisi</h1>
            <p>Founder of the Poor Clares</p>
            <p>Saint Clare (1194-1253) left her noble household to follow Christ in joyful poverty. She guided her sisters at San Damiano for forty years.</p>
            <blockquote>“Love God, serve God; everything is in that.” — Saint Clare</blockquote>
            <p>Saint Clare, mirror of Gospel simplicity, pray for us. Amen.</p>
          </main>
        </body>
      </html>
    `;

    const parsed = parseSaintPageHtml(html, {
      url: 'https://mycatholic.life/saints/saints-of-the-liturgical-year/august-11-saint-clare/',
      month: 8,
      day: 11,
    });

    expect(parsed.slug).toBe('clare-of-assisi');
    expect(parsed.feastMonth).toBe(8);
    expect(parsed.feastDay).toBe(11);
    expect(parsed.subtitle).toBe('Founder of the Poor Clares');
    expect(parsed.lived).toBe('1194–1253');
    expect(parsed.background).toBe(
      'Saint Clare (1194-1253) left her noble household to follow Christ in joyful poverty.',
    );
    expect(parsed.life).toEqual(['She guided her sisters at San Damiano for forty years.']);
    expect(parsed.messageQuote).toBe('Love God, serve God; everything is in that.');
    expect(parsed.messageSource).toBe('Saint Clare');
    expect(parsed.closingPrayer?.text).toEqual([
      'Saint Clare, mirror of Gospel simplicity, pray for us. Amen.',
    ]);
    expect(parsed.portraitUrl).toBeNull();
  });
});

describe('parseImportFileRecords', () => {
  it('validates and normalizes valid JSON records in array or { saints } wrapper format', () => {
    const payload = {
      saints: [
        {
          name: 'Saint Pio of Pietrelcina',
          feastMonth: 9,
          feastDay: 23,
          rank: 'Memorial',
          patronOf: ['Confessors', 'Adolescents'],
          background:
            'Padre Pio was a Capuchin friar known for his devotion to the Eucharist and the confessional.',
          life: 'He spent decades hearing confessions in San Giovanni Rotondo.',
          closingPrayer: 'Saint Padre Pio, teach us to pray, hope, and not worry. Amen.',
          portraitUrl: 'https://example.org/portraits/padre-pio.jpg',
          sourceUrl: 'https://mycatholic.life/saints/september-23-padre-pio/',
        },
        {
          name: 'Saint Benedict of Nursia',
          feastMonth: 7,
          feastDay: 11,
          background: 'Father of Western monasticism who wrote the Rule of Saint Benedict.',
          life: ['He founded twelve monasteries at Subiaco and later Monte Cassino.'],
          closingPrayer: {
            slug: 'medal-prayer',
            title: 'Prayer of Saint Benedict',
            kind: 'Traditional',
            text: ['May the Holy Cross be my light.'],
          },
        },
      ],
    };

    const parsed = parseImportFileRecords(payload);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].slug).toBe('padre-pio');
    expect(parsed[0].life).toEqual([
      'He spent decades hearing confessions in San Giovanni Rotondo.',
    ]);
    expect(parsed[0].teaser).toContain('Padre Pio was a Capuchin friar');
    expect(parsed[0].closingPrayer).toEqual({
      slug: 'closing-prayer',
      title: 'Prayer to Saint Pio of Pietrelcina',
      kind: 'Closing Prayer',
      note: 'Closing prayer from the liturgical biography.',
      text: ['Saint Padre Pio, teach us to pray, hope, and not worry. Amen.'],
    });

    expect(parsed[1].slug).toBe('benedict');
    expect(parsed[1].closingPrayer).toEqual({
      slug: 'medal-prayer',
      title: 'Prayer of Saint Benedict',
      kind: 'Traditional',
      note: null,
      text: ['May the Holy Cross be my light.'],
    });
  });

  it('rejects invalid dates, non-HTTPS URLs, and invalid names with ZodError', () => {
    expect(() =>
      parseImportFileRecords([
        {
          name: 'Invalid Date Saint',
          feastMonth: 2,
          feastDay: 30,
          background: 'Cannot exist on February 30.',
        },
      ]),
    ).toThrow(ZodError);

    expect(() =>
      parseImportFileRecords([
        {
          name: 'Insecure URL Saint',
          feastMonth: 5,
          feastDay: 1,
          sourceUrl: 'http://mycatholic.life/saints/may-1/',
        },
      ]),
    ).toThrow(ZodError);

    expect(() =>
      parseImportFileRecords([
        {
          name: 'A',
          feastMonth: 5,
          feastDay: 1,
        },
      ]),
    ).toThrow(ZodError);
  });
});

describe('detectAntiBotChallenge', () => {
  it('flags HTTP 403, 429, 503 Cloudflare, and CAPTCHA/interstitial HTML while allowing clean 200 HTML', () => {
    expect(detectAntiBotChallenge(403, '<html>Forbidden</html>')).toEqual({
      blocked: true,
      reason: expect.stringContaining('403'),
    });

    expect(detectAntiBotChallenge(429, '<html>Slow down</html>')).toEqual({
      blocked: true,
      reason: expect.stringContaining('429'),
    });

    expect(
      detectAntiBotChallenge(503, '<html><body>Cloudflare DDoS protection</body></html>'),
    ).toEqual({
      blocked: true,
      reason: expect.stringContaining('503'),
    });

    expect(
      detectAntiBotChallenge(
        200,
        '<html><head><title>Just a moment...</title></head><body><script src="/cdn-cgi/challenge-platform/scripts/jsd/main.js"></script></body></html>',
      ).blocked,
    ).toBe(true);

    expect(
      detectAntiBotChallenge(200, '<div class="cf-turnstile" data-sitekey="abc"></div>').blocked,
    ).toBe(true);

    expect(
      detectAntiBotChallenge(200, '<div class="g-recaptcha">Verify you are human</div>').blocked,
    ).toBe(true);

    expect(
      detectAntiBotChallenge(200, '<div class="h-captcha"></div>').blocked,
    ).toBe(true);

    expect(
      detectAntiBotChallenge(
        200,
        '<!doctype html><html><head><title>Saint Francis of Assisi</title></head><body><article><h1>Saint Francis</h1><p>Peace and all good.</p></article></body></html>',
      ),
    ).toEqual({
      blocked: false,
      reason: null,
    });
  });
});
