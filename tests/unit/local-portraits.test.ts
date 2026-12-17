import { describe, expect, it } from 'vitest';
import {
  findMatchingPortraitFilename,
  formatFeastDatePrefix,
  lookupPortraitCredit,
  parsePortraitCreditsManifest,
  parsePortraitFilenameDate,
} from '@/lib/saints/local-portraits';

describe('local date-keyed portrait filename helpers', () => {
  it('formats zero-padded MM-DD prefixes', () => {
    expect(formatFeastDatePrefix(1, 1)).toBe('01-01');
    expect(formatFeastDatePrefix(3, 19)).toBe('03-19');
    expect(formatFeastDatePrefix(12, 25)).toBe('12-25');
  });

  it('prefers slug-qualified MM-DD-<slug>.<ext> over bare MM-DD.<ext> case-insensitively', () => {
    const files = [
      'README.md',
      '01-01.JPG',
      '01-01-solemnity-of-mary-mother-of-god.webp',
      '03-19.png',
      '10-04.heic',
    ];

    expect(
      findMatchingPortraitFilename(files, 1, 1, 'solemnity-of-mary-mother-of-god'),
    ).toBe('01-01-solemnity-of-mary-mother-of-god.webp');
    expect(findMatchingPortraitFilename(files, 1, 1, 'other-co-feast')).toBe('01-01.JPG');
    expect(findMatchingPortraitFilename(files, 3, 19, 'joseph')).toBe('03-19.png');
    expect(findMatchingPortraitFilename(files, 10, 4, 'francis')).toBe('10-04.heic');
    expect(findMatchingPortraitFilename(files, 6, 13, 'anthony')).toBeNull();
    expect(findMatchingPortraitFilename(files, 2, 30, 'invalid')).toBeNull();
  });

  it('parses valid MM-DD and MM-DD-<slug> filenames and rejects invalid dates or non-images', () => {
    expect(parsePortraitFilenameDate('01-01.jpg')).toEqual({
      feastMonth: 1,
      feastDay: 1,
      slug: null,
    });
    expect(parsePortraitFilenameDate('02-29-oswald.PNG')).toEqual({
      feastMonth: 2,
      feastDay: 29,
      slug: 'oswald',
    });
    expect(parsePortraitFilenameDate('03-19-joseph.jpeg')).toEqual({
      feastMonth: 3,
      feastDay: 19,
      slug: 'joseph',
    });

    expect(parsePortraitFilenameDate('README.md')).toBeNull();
    expect(parsePortraitFilenameDate('02-30.jpg')).toBeNull();
    expect(parsePortraitFilenameDate('13-01.jpg')).toBeNull();
    expect(parsePortraitFilenameDate('01-01.gif')).toBeNull();
    expect(parsePortraitFilenameDate('01-01-Bad_Slug.jpg')).toBeNull();
  });

  it('validates credits.json manifests and resolves entries by filename or slug', () => {
    const manifest = parsePortraitCreditsManifest({
      '12-14.webp': {
        portraitPosX: 78,
        portraitPosY: 22,
      },
      '12-02-bibiana.jpg': {
        portraitCredit: 'Gian Lorenzo Bernini, “Saint Bibiana” — public domain, via Wikimedia Commons',
        portraitAlt: 'Portrait of Saint Bibiana',
        sourcePageUrl: 'https://commons.wikimedia.org/wiki/File:Santa_Bibiana.jpg',
        license: 'public domain',
      },
      'john-of-matha': {
        portraitCredit: 'Theodor van Thulden, “Saint John of Matha” — public domain, via Wikimedia Commons',
      },
    });

    expect(lookupPortraitCredit(manifest, '12-14.webp', 'john-of-the-cross')).toEqual({
      portraitPosX: 78,
      portraitPosY: 22,
    });
    expect(lookupPortraitCredit(manifest, '12-02-BIBIANA.JPG', 'bibiana')?.portraitCredit).toContain(
      'Bernini',
    );
    expect(lookupPortraitCredit(manifest, '12-17.jpg', 'john-of-matha')?.portraitCredit).toContain(
      'Thulden',
    );
    expect(lookupPortraitCredit(manifest, '12-20.jpg', 'philogonius')).toBeNull();

    expect(() =>
      parsePortraitCreditsManifest({
        'bad.jpg': { portraitPosX: 120 },
      }),
    ).toThrow();
    expect(() =>
      parsePortraitCreditsManifest({
        'bad.jpg': { sourcePageUrl: 'http://commons.wikimedia.org/wiki/File:Test.jpg' },
      }),
    ).toThrow();
  });
});
