import { describe, expect, it } from 'vitest';
import { safeNextPath } from '@/lib/auth/safe-next-path';
import {
  formatFeastLabel,
  getSaintMonogram,
  getSaintTeaser,
  isRubricLine,
  matchesFeastQuery,
  slugifySaintName,
  stripSaintHonorific,
} from '@/lib/saints/format';
import {
  dayOfYear,
  daysUntilFeast,
  getDailyPrayerBucket,
  isLeapYear,
  parseStrictDateParam,
  resolveLocalCalendarParts,
  selectSaintOfTheDay,
  type RotatableSaint,
} from '@/lib/saints/rotation';

const SAMPLE_SAINTS: RotatableSaint[] = [
  { id: '1', slug: 'francis', feast_month: 10, feast_day: 4 },
  { id: '2', slug: 'joseph', feast_month: 3, feast_day: 19 },
  { id: '3', slug: 'anthony', feast_month: 6, feast_day: 13 },
  { id: '4', slug: 'therese', feast_month: 10, feast_day: 1 },
  { id: '5', slug: 'padre-pio', feast_month: 9, feast_day: 23 },
];

describe('rotation & calendar helpers', () => {
  it('handles zero published saints safely without division by zero', () => {
    expect(selectSaintOfTheDay([], { year: 2026, month: 10, day: 4 })).toBeNull();
  });

  it('matches exact feast day regardless of input ordering', () => {
    const picked = selectSaintOfTheDay(SAMPLE_SAINTS, { year: 2026, month: 3, day: 19 });
    expect(picked?.saint.slug).toBe('joseph');
    expect(picked?.isFeast).toBe(true);
    expect(picked?.coFeastSaints).toEqual([]);
  });

  it('deterministically rotates co-feasts by year and surfaces secondary saints', () => {
    const coFeastPool: RotatableSaint[] = [
      ...SAMPLE_SAINTS,
      { id: '6', slug: 'faustina', feast_month: 10, feast_day: 5 },
      { id: '7', slug: 'francis-xavier-seelos', feast_month: 10, feast_day: 5 },
    ];
    const evenYear = selectSaintOfTheDay(coFeastPool, { year: 2026, month: 10, day: 5 });
    const oddYear = selectSaintOfTheDay(coFeastPool, { year: 2027, month: 10, day: 5 });
    expect(evenYear?.isFeast).toBe(true);
    expect(oddYear?.isFeast).toBe(true);
    expect(evenYear?.saint.slug).not.toBe(oddYear?.saint.slug);
    expect(evenYear?.coFeastSaints).toHaveLength(1);
  });

  it('rotates canonically across all saints on non-feast days', () => {
    const d1 = selectSaintOfTheDay(SAMPLE_SAINTS, { year: 2026, month: 1, day: 1 });
    const d2 = selectSaintOfTheDay(SAMPLE_SAINTS, { year: 2026, month: 1, day: 2 });
    expect(d1?.isFeast).toBe(false);
    expect(d2?.isFeast).toBe(false);
    expect(d1?.saint.slug).not.toBe(d2?.saint.slug);
  });

  it('observes Feb 29 feasts on Feb 28 in non-leap years and Feb 29 in leap years', () => {
    const leapPool: RotatableSaint[] = [
      { id: 'leap', slug: 'oswald', feast_month: 2, feast_day: 29 },
    ];
    expect(isLeapYear(2026)).toBe(false);
    expect(isLeapYear(2028)).toBe(true);

    const nonLeapPick = selectSaintOfTheDay(leapPool, { year: 2026, month: 2, day: 28 });
    expect(nonLeapPick?.isFeast).toBe(true);
    expect(daysUntilFeast({ month: 2, day: 29 }, { year: 2026, month: 2, day: 27 })).toBe(1);
    expect(daysUntilFeast({ month: 2, day: 29 }, { year: 2028, month: 2, day: 28 })).toBe(1);
  });

  it('rejects malformed or overflowing ?date= strings', () => {
    expect(parseStrictDateParam('2026-02-31')).toBeNull();
    expect(parseStrictDateParam('2026-02-29')).toBeNull();
    expect(parseStrictDateParam('2028-02-29')).toEqual({ year: 2028, month: 2, day: 29 });
    expect(parseStrictDateParam('2026-04-31')).toBeNull();
    expect(parseStrictDateParam('2026-10-04')).toEqual({ year: 2026, month: 10, day: 4 });
  });

  it('computes UTC dayOfYear without DST drift and picks daily prayer buckets', () => {
    expect(dayOfYear({ year: 2026, month: 1, day: 1 })).toBe(1);
    expect(dayOfYear({ year: 2026, month: 12, day: 31 })).toBe(365);
    expect(dayOfYear({ year: 2028, month: 12, day: 31 })).toBe(366);
    expect(getDailyPrayerBucket(6)).toBe('morning');
    expect(getDailyPrayerBucket(15)).toBe('devotion');
    expect(getDailyPrayerBucket(21)).toBe('evening');
  });

  it('safely falls back to UTC for invalid timezone strings', () => {
    const fixed = new Date('2026-10-04T02:00:00Z');
    expect(resolveLocalCalendarParts('Invalid/Zone', fixed)).toEqual({
      year: 2026,
      month: 10,
      day: 4,
      hour: 2,
    });
    expect(resolveLocalCalendarParts('Asia/Singapore', fixed)).toEqual({
      year: 2026,
      month: 10,
      day: 4,
      hour: 10,
    });
  });
});

describe('format helpers', () => {
  it('strips Catholic honorific prefixes cleanly for monograms and short labels', () => {
    expect(stripSaintHonorific('Saint Joseph')).toBe('Joseph');
    expect(stripSaintHonorific('St. Anthony of Padua')).toBe('Anthony of Padua');
    expect(stripSaintHonorific('Blessed Carlo Acutis')).toBe('Carlo Acutis');
    expect(stripSaintHonorific('Pope Saint John Paul II')).toBe('John Paul II');
    expect(stripSaintHonorific('Our Lady of Lourdes')).toBe('Lourdes');
    expect(getSaintMonogram('Blessed Carlo Acutis')).toBe('C');
    expect(getSaintMonogram('Pope Saint John XXIII')).toBe('J');
  });

  it('treats only parenthetical lines as rubrics and preserves "Pray ..." lines', () => {
    expect(isRubricLine('(Mention your intention.)')).toBe(true);
    expect(isRubricLine('Pray for us, O Holy Mother of God.')).toBe(false);
    expect(isRubricLine('Pray one Our Father, one Hail Mary.')).toBe(false);
  });

  it('slugifies diacritics via NFKD normalization', () => {
    expect(slugifySaintName('Saint Thérèse of Lisieux')).toBe('saint-therese-of-lisieux');
    expect(slugifySaintName('Thérèse')).toBe('therese');
  });

  it('falls back teaser cleanly to background excerpt when null', () => {
    expect(getSaintTeaser('Custom teaser', 'Long background')).toBe('Custom teaser');
    const fallback = getSaintTeaser(
      null,
      'Joseph was a carpenter of Nazareth, descended from the house of King David. God chose him to be the husband of Mary.',
      55,
    );
    expect(fallback.endsWith('…')).toBe(true);
    expect(fallback.length).toBeLessThanOrEqual(56);
  });

  it('matches both US and GB and abbreviated feast date search queries', () => {
    expect(formatFeastLabel(3, 19)).toBe('March 19');
    expect(matchesFeastQuery(3, 19, 'March 19')).toBe(true);
    expect(matchesFeastQuery(3, 19, '19 March')).toBe(true);
    expect(matchesFeastQuery(3, 19, 'Mar 19')).toBe(true);
    expect(matchesFeastQuery(3, 19, '19 mar')).toBe(true);
    expect(matchesFeastQuery(3, 19, 'October')).toBe(false);
  });
});

describe('safeNextPath open-redirect guard', () => {
  it('allows valid internal paths and rejects bypass payloads and auth loops', () => {
    expect(safeNextPath('/saints/francis?tab=prayers')).toBe('/saints/francis?tab=prayers');
    expect(safeNextPath('//evil.com')).toBe('/');
    expect(safeNextPath('/\\evil.com')).toBe('/');
    expect(safeNextPath('https://evil.com')).toBe('/');
    expect(safeNextPath('/\n/evil.com')).toBe('/');
    expect(safeNextPath('/login?next=/admin')).toBe('/');
    expect(safeNextPath('/login/step-2')).toBe('/');
    expect(safeNextPath('/register')).toBe('/');
    expect(safeNextPath('/register?email=test@example.com')).toBe('/');
    expect(safeNextPath('/register/verify')).toBe('/');
    expect(safeNextPath('/forgot-password')).toBe('/');
    expect(safeNextPath('/forgot-password/reset')).toBe('/');
    expect(safeNextPath('/auth/callback?code=123')).toBe('/');
  });
});
