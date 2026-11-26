import { describe, expect, it } from 'vitest';
import { isRubricLine } from '@/lib/saints/format';
import { isValidMonthDay } from '@/lib/saints/rotation';
import { SEED_DAILY_PRAYERS, SEED_SAINTS } from '@/lib/saints/seed-data';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const UUID_JPG_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/;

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

  it('validates all 12 daily prayers and confirms "Pray for us..." lines stay normal prayer text', () => {
    expect(SEED_DAILY_PRAYERS).toHaveLength(12);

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
});
