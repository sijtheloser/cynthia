import { describe, expect, it } from 'vitest';
import {
  parseDateRangeExpression,
  parsePopulatedDatesFromCalendarMarkdown,
  renderSaintsCalendarMarkdown,
  type CalendarLedgerRow,
} from '@/lib/saints/calendar-ledger';
import {
  extractVerbatimPageContent,
  isTrustedCatholicUrl,
} from '@/lib/saints/source-fetcher';

describe('calendar ledger & date-range helpers', () => {
  it('parses single dates, same-month ranges, numeric ranges, cross-month ranges, and year wrap', () => {
    expect(parseDateRangeExpression('December 5')).toEqual([
      { month: 12, day: 5, key: '12-05' },
    ]);

    const dec1To10 = parseDateRangeExpression('December 1 - 10');
    expect(dec1To10).toHaveLength(10);
    expect(dec1To10[0]).toEqual({ month: 12, day: 1, key: '12-01' });
    expect(dec1To10[9]).toEqual({ month: 12, day: 10, key: '12-10' });

    expect(parseDateRangeExpression('Dec 1-3').map((d) => d.key)).toEqual([
      '12-01',
      '12-02',
      '12-03',
    ]);

    expect(parseDateRangeExpression('12/01 - 12/03').map((d) => d.key)).toEqual([
      '12-01',
      '12-02',
      '12-03',
    ]);

    expect(parseDateRangeExpression('January 30 - February 2').map((d) => d.key)).toEqual([
      '01-30',
      '01-31',
      '02-01',
      '02-02',
    ]);

    expect(parseDateRangeExpression('Dec 30 - Jan 2').map((d) => d.key)).toEqual([
      '12-30',
      '12-31',
      '01-01',
      '01-02',
    ]);

    expect(() => parseDateRangeExpression('February 30')).toThrow(/Invalid calendar date/i);
    expect(() => parseDateRangeExpression('')).toThrow(/cannot be empty/i);
  });

  it('renders metadata-only calendar markdown and round-trips populated MM-DD keys', () => {
    const rows: CalendarLedgerRow[] = [
      {
        feastMonth: 1,
        feastDay: 1,
        name: 'Solemnity of Mary, Mother of God',
        slug: 'solemnity-of-mary',
        status: 'published',
        hasPortrait: false,
        prayerCount: 1,
        hasNovena: false,
        sourceUrl: 'https://mycatholic.life/saints/saints-of-the-liturgical-year/',
      },
      {
        feastMonth: 3,
        feastDay: 19,
        name: 'Saint Joseph',
        slug: 'joseph',
        status: 'published',
        hasPortrait: true,
        prayerCount: 2,
        hasNovena: true,
        sourceUrl: null,
      },
      {
        feastMonth: 10,
        feastDay: 4,
        name: 'Saint Francis of Assisi',
        slug: 'francis',
        status: 'draft',
        hasPortrait: true,
        prayerCount: 1,
        hasNovena: true,
        sourceUrl: 'https://www.vaticannews.va/en/saints/10/04/st--francis-of-assisi.html',
      },
    ];

    const markdown = renderSaintsCalendarMarkdown(rows, '2026-12-07T00:00:00.000Z');
    expect(markdown).toContain('**Unique calendar dates populated:** 3 / 366');
    expect(markdown).toContain('**Total saint entries:** 3 (2 published, 1 draft)');
    expect(markdown).toContain('**Missing portraits (Marian monogram fallback):** 1');
    expect(markdown).toContain('| 01-01 | Solemnity of Mary, Mother of God | `solemnity-of-mary` | published | Monogram | 1 | No |');
    expect(markdown).toContain('| 03-19 | Saint Joseph | `joseph` | published | Uploaded | 2 | Yes | — |');

    const populated = parsePopulatedDatesFromCalendarMarkdown(markdown);
    expect(Array.from(populated).sort()).toEqual(['01-01', '03-19', '10-04']);
  });
});

describe('primary Catholic source fetcher helpers', () => {
  it('validates https vetted Catholic domains and subdomains while rejecting untrusted or http URLs', () => {
    expect(isTrustedCatholicUrl('https://www.vaticannews.va/en/saints/12/03.html').trusted).toBe(
      true,
    );
    expect(isTrustedCatholicUrl('https://franciscanmedia.org/saint-of-the-day/').trusted).toBe(
      true,
    );
    expect(isTrustedCatholicUrl('https://www.catholicculture.org/culture/liturgicalyear/').trusted).toBe(
      true,
    );
    expect(isTrustedCatholicUrl('http://www.vaticannews.va/en/saints/12/03.html').trusted).toBe(
      false,
    );
    expect(isTrustedCatholicUrl('https://example.com/saint').trusted).toBe(false);
    expect(isTrustedCatholicUrl('not-a-url').trusted).toBe(false);
  });

  it('extracts verbatim title, blockquotes, and paragraphs while stripping scripts, nav, and footer chrome', () => {
    const html = `
      <!doctype html>
      <html>
        <head>
          <title>Saint Francis Xavier - Vatican News</title>
          <style>.hidden { display: none; }</style>
        </head>
        <body>
          <header><nav><p>Navigation Link</p></nav></header>
          <article>
            <h1>Saint Francis Xavier, Priest and Missionary</h1>
            <script>console.log('ignore me');</script>
            <blockquote>&ldquo;What does it profit a man to gain the whole world and lose his soul?&rdquo;</blockquote>
            <p>Francis Xavier was born in Navarre in 1506 and co-founded the Society of Jesus with Saint Ignatius of Loyola.</p>
            <p>He preached the Gospel across India, Malacca, and Japan before dying on Shangchuan Island in 1552.</p>
            <p>Cookie Policy</p>
          </article>
          <footer><p>Copyright © Vatican News</p></footer>
        </body>
      </html>
    `;

    const extracted = extractVerbatimPageContent(
      html,
      'https://www.vaticannews.va/en/saints/12/03/st--francis-xavier.html',
    );
    expect(extracted.title).toBe('Saint Francis Xavier, Priest and Missionary');
    expect(extracted.blockquotes).toEqual([
      '“What does it profit a man to gain the whole world and lose his soul?”',
    ]);
    expect(extracted.paragraphs).toEqual([
      'Francis Xavier was born in Navarre in 1506 and co-founded the Society of Jesus with Saint Ignatius of Loyola.',
      'He preached the Gospel across India, Malacca, and Japan before dying on Shangchuan Island in 1552.',
    ]);
  });
});
