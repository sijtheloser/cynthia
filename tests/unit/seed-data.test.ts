import { describe, expect, it } from 'vitest';
import { isRubricLine } from '@/lib/saints/format';
import {
  CURATED_SAINT_NOVENAS,
  CURATED_SAINT_PRAYERS,
  SEED_STANDALONE_NOVENAS,
  mergeCuratedSaintPrayers,
} from '@/lib/saints/novena-seed-data';
import { isValidMonthDay } from '@/lib/saints/rotation';
import { SaintNovenaInputSchema, SaintPrayerInputSchema } from '@/lib/saints/schemas';
import { SEED_DAILY_PRAYERS, SEED_SAINTS } from '@/lib/saints/seed-data';
import { StandaloneNovenaPublishSchema } from '@/lib/saints/standalone-novena-schemas';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const UUID_JPG_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/;

const CORE_DAILY_PRAYER_SLUGS = [
  'morning-offering',
  'guardian-angel',
  'act-of-contrition',
  'evening-examen',
  'the-angelus',
  'regina-caeli',
  'memorare',
  'st-michael',
  'our-father',
  'hail-mary',
  'glory-be',
  'hail-holy-queen',
] as const;

const CORE_STANDALONE_NOVENA_SLUGS = [
  'sacred-heart-of-jesus',
  'holy-spirit',
  'divine-mercy',
  'novena-of-surrender',
  'our-lady-of-perpetual-help',
] as const;

describe('seed data integrity', () => {
  it('validates all 5 prototype saints against SQL schema constraints', () => {
    expect(SEED_SAINTS).toHaveLength(5);

    const slugs = new Set<string>();
    const portraitPaths = new Set<string>();

    for (const saint of SEED_SAINTS) {
      expect(SLUG_RE.test(saint.slug)).toBe(true);
      expect(slugs.has(saint.slug)).toBe(false);
      slugs.add(saint.slug);

      expect(UUID_JPG_RE.test(saint.portraitPath)).toBe(true);
      expect(portraitPaths.has(saint.portraitPath)).toBe(false);
      portraitPaths.add(saint.portraitPath);

      expect(isValidMonthDay(saint.feastMonth, saint.feastDay)).toBe(true);
      expect(saint.sourceUrl.startsWith('https://')).toBe(true);
      expect(saint.background.trim().length).toBeGreaterThan(20);
      expect(saint.life.length).toBeGreaterThan(0);
      expect(saint.novena.days).toHaveLength(9);

      for (const day of saint.novena.days) {
        expect(day.theme.trim().length).toBeGreaterThan(0);
        expect(day.text.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('validates all 24 daily prayers, preserves core slugs, and keeps "Pray for us..." lines as normal prayer text', () => {
    expect(SEED_DAILY_PRAYERS).toHaveLength(24);

    const slugs = new Set<string>();
    const categoryCounts: Record<'morning' | 'evening' | 'devotion' | 'common', number> = {
      morning: 0,
      evening: 0,
      devotion: 0,
      common: 0,
    };

    for (const prayer of SEED_DAILY_PRAYERS) {
      expect(SLUG_RE.test(prayer.slug)).toBe(true);
      expect(slugs.has(prayer.slug)).toBe(false);
      slugs.add(prayer.slug);
      expect(prayer.title.trim().length).toBeGreaterThan(0);
      expect(prayer.kind.trim().length).toBeGreaterThan(0);
      expect(prayer.text.length).toBeGreaterThan(0);
      for (const line of prayer.text) {
        expect(line.trim().length).toBeGreaterThan(0);
      }
      categoryCounts[prayer.category] += 1;
    }

    for (const coreSlug of CORE_DAILY_PRAYER_SLUGS) {
      expect(slugs.has(coreSlug)).toBe(true);
    }

    expect(categoryCounts.morning).toBeGreaterThanOrEqual(4);
    expect(categoryCounts.evening).toBeGreaterThanOrEqual(4);
    expect(categoryCounts.devotion).toBeGreaterThanOrEqual(6);
    expect(categoryCounts.common).toBeGreaterThanOrEqual(6);

    const angelus = SEED_DAILY_PRAYERS.find((p) => p.slug === 'the-angelus');
    const regina = SEED_DAILY_PRAYERS.find((p) => p.slug === 'regina-caeli');
    expect(angelus).toBeDefined();
    expect(regina).toBeDefined();

    const angelusPrayLine = angelus!.text.find((line) => line.startsWith('Pray for us'));
    const reginaPrayLine = regina!.text.find((line) => line.startsWith('Pray for us'));
    expect(angelusPrayLine).toBeDefined();
    expect(reginaPrayLine).toBeDefined();
    expect(isRubricLine(angelusPrayLine!)).toBe(false);
    expect(isRubricLine(reginaPrayLine!)).toBe(false);
    expect(isRubricLine('(Let us pray.)')).toBe(true);
  });

  it('validates all 5 core standalone novenas against StandaloneNovenaPublishSchema', () => {
    expect(SEED_STANDALONE_NOVENAS).toHaveLength(5);

    const slugs = new Set<string>();
    for (const novena of SEED_STANDALONE_NOVENAS) {
      expect(slugs.has(novena.slug)).toBe(false);
      slugs.add(novena.slug);

      const parsed = StandaloneNovenaPublishSchema.safeParse({
        ...novena,
        status: 'published',
      });
      expect(parsed.success).toBe(true);
    }

    for (const expectedSlug of CORE_STANDALONE_NOVENA_SLUGS) {
      expect(slugs.has(expectedSlug)).toBe(true);
    }
  });

  it('validates curated saint novenas and traditional saint prayers', () => {
    const novenaSlugs = Object.keys(CURATED_SAINT_NOVENAS);
    expect(novenaSlugs.length).toBeGreaterThanOrEqual(15);
    expect(novenaSlugs.length).toBeLessThanOrEqual(20);

    for (const [slug, novena] of Object.entries(CURATED_SAINT_NOVENAS)) {
      expect(SLUG_RE.test(slug)).toBe(true);
      const parsed = SaintNovenaInputSchema.safeParse(novena);
      expect(parsed.success).toBe(true);
    }

    const prayerSaintSlugs = Object.keys(CURATED_SAINT_PRAYERS);
    expect(prayerSaintSlugs.length).toBeGreaterThanOrEqual(10);

    for (const [saintSlug, prayers] of Object.entries(CURATED_SAINT_PRAYERS)) {
      expect(SLUG_RE.test(saintSlug)).toBe(true);
      expect(prayers.length).toBeGreaterThan(0);

      const seenPrayerSlugs = new Set<string>();
      for (const prayer of prayers) {
        const parsed = SaintPrayerInputSchema.safeParse(prayer);
        expect(parsed.success).toBe(true);
        expect(seenPrayerSlugs.has(prayer.slug)).toBe(false);
        seenPrayerSlugs.add(prayer.slug);
      }
    }

    const padrePio = SEED_SAINTS.find((s) => s.slug === 'padre-pio')!;
    const merged = mergeCuratedSaintPrayers(padrePio.prayers, CURATED_SAINT_PRAYERS['padre-pio']);
    expect(merged.map((p) => p.slug)).toEqual(['sacred-heart', 'intercession', 'stay-with-me-lord']);
  });
});
