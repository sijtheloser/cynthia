import { describe, expect, it } from 'vitest';
import {
  buildCommonsFilePageUrl,
  buildSaintSearchQueries,
  classifyWikimediaLicense,
  formatPortraitCredit,
  isAllowedWikimediaUrl,
  isRelevantSaintSummary,
  renderPortraitReviewHtml,
  scorePortraitCandidate,
  selectBestDownloadUrl,
  stripWikimediaHtml,
  type WikimediaExtMetadata,
} from '@/lib/saints/wikimedia-portraits';

describe('wikimedia portrait helpers', () => {
  it('allows only HTTPS URLs on permitted Wikimedia/Wikipedia/Wikidata hosts', () => {
    expect(isAllowedWikimediaUrl('https://commons.wikimedia.org/wiki/File:Test.jpg')).toBe(true);
    expect(isAllowedWikimediaUrl('https://upload.wikimedia.org/wikipedia/commons/a/ab/Test.jpg')).toBe(true);
    expect(isAllowedWikimediaUrl('https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b0/Test.jpg/1280px-Test.jpg')).toBe(true);
    expect(isAllowedWikimediaUrl('https://en.wikipedia.org/w/api.php')).toBe(true);
    expect(isAllowedWikimediaUrl('https://www.wikidata.org/w/api.php')).toBe(true);

    expect(isAllowedWikimediaUrl('http://upload.wikimedia.org/test.jpg')).toBe(false);
    expect(isAllowedWikimediaUrl('https://evil.example.com/test.jpg')).toBe(false);
    expect(isAllowedWikimediaUrl('https://wikimedia.org.evil.com/test.jpg')).toBe(false);
    expect(isAllowedWikimediaUrl('')).toBe(false);
  });

  it('strips HTML markup and decodes entities in Wikimedia extmetadata', () => {
    expect(
      stripWikimediaHtml('<a href="https://example.org">Guido Reni</a> &amp; workshop &nbsp; (17th&nbsp;c.)'),
    ).toBe('Guido Reni & workshop (17th c.)');
    expect(stripWikimediaHtml('<style>.x{color:red}</style><span>Saint&nbsp;Bibiana</span>')).toBe(
      'Saint Bibiana',
    );
  });

  it('classifies open licenses and fails closed on restricted or unknown licenses', () => {
    expect(classifyWikimediaLicense({ LicenseShortName: { value: 'Public domain' } })).toMatchObject({
      allowed: true,
      tier: 'pd',
      label: 'public domain',
    });
    expect(classifyWikimediaLicense({ License: { value: 'pd-old-100' } })).toMatchObject({
      allowed: true,
      tier: 'pd',
      label: 'public domain',
    });
    expect(classifyWikimediaLicense({ LicenseShortName: { value: 'CC0' } })).toMatchObject({
      allowed: true,
      tier: 'cc0',
      label: 'CC0',
    });
    expect(classifyWikimediaLicense({ LicenseShortName: { value: 'CC BY 4.0' } })).toMatchObject({
      allowed: true,
      tier: 'cc-by',
      label: 'CC BY 4.0',
    });
    expect(classifyWikimediaLicense({ LicenseShortName: { value: 'CC BY-SA 4.0' } })).toMatchObject({
      allowed: true,
      tier: 'cc-by-sa',
      label: 'CC BY-SA 4.0',
    });

    const rejectedCases: Array<WikimediaExtMetadata | undefined> = [
      undefined,
      {},
      { NonFree: { value: 'true' }, LicenseShortName: { value: 'Public domain' } },
      { LicenseShortName: { value: 'CC BY-NC 4.0' } },
      { LicenseShortName: { value: 'CC BY-ND 4.0' } },
      { LicenseShortName: { value: 'Fair use' } },
      { LicenseShortName: { value: 'Copyrighted' }, UsageTerms: { value: 'All rights reserved' } },
      { LicenseShortName: { value: 'GFDL' }, UsageTerms: { value: 'GNU Free Documentation License' } },
    ];

    for (const meta of rejectedCases) {
      const result = classifyWikimediaLicense(meta);
      expect(result.allowed).toBe(false);
      expect(result.tier).toBe('rejected');
    }
  });

  it('selects safe raster URLs or 1280px thumburls while rejecting SVGs, GIFs, and external hosts', () => {
    expect(
      selectBestDownloadUrl({
        url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Portrait.jpg',
        thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Portrait.jpg/1280px-Portrait.jpg',
        mime: 'image/jpeg',
        size: 400_000,
        width: 900,
        height: 1200,
      }),
    ).toBe('https://upload.wikimedia.org/wikipedia/commons/a/ab/Portrait.jpg');

    expect(
      selectBestDownloadUrl({
        url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Museum_Scan.tif',
        thumburl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Museum_Scan.tif/lossy-page1-1280px-Museum_Scan.tif.jpg',
        mime: 'image/tiff',
        size: 45_000_000,
        width: 4000,
        height: 5000,
      }),
    ).toBe(
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Museum_Scan.tif/lossy-page1-1280px-Museum_Scan.tif.jpg',
    );

    expect(
      selectBestDownloadUrl({
        url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Coat.svg',
        thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Coat.svg/1280px-Coat.svg.png',
        mime: 'image/svg+xml',
        size: 12_000,
        width: 800,
        height: 800,
      }),
    ).toBeNull();

    expect(
      selectBestDownloadUrl({
        url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Anim.gif',
        mime: 'image/gif',
        size: 100_000,
        width: 500,
        height: 500,
      }),
    ).toBeNull();

    expect(
      selectBestDownloadUrl({
        url: 'https://example.org/other.jpg',
        mime: 'image/jpeg',
        size: 100_000,
        width: 800,
        height: 1000,
      }),
    ).toBeNull();
  });

  it('formats attribution credits cleanly and clamps to <= 240 chars', () => {
    const pdLicense = classifyWikimediaLicense({ LicenseShortName: { value: 'Public domain' } });
    expect(
      formatPortraitCredit(
        {
          Artist: { value: '<a href="https://commons.wikimedia.org">Pietro da Cortona</a>' },
          ObjectName: { value: 'Saint Bibiana' },
        },
        'File:Pietro_da_Cortona_Santa_Bibiana.jpg',
        pdLicense,
      ),
    ).toBe('Pietro da Cortona, “Saint Bibiana” — public domain, via Wikimedia Commons');

    expect(
      formatPortraitCredit(
        { Artist: { value: 'Unknown artist' } },
        'File:Icon_of_Saint_Sabbas.jpg',
        pdLicense,
      ),
    ).toBe('“Icon of Saint Sabbas” — public domain, via Wikimedia Commons');

    expect(
      formatPortraitCredit(
        {
          Artist: { value: 'The original uploader was Alekjds at English Wikipedia .' },
          ObjectName: {
            value:
              'French: Sainte Adélaïde de France title QS:P1476,fr:"Sainte Adélaïde de France" label QS:Lfr,"Sainte Adélaïde de France"',
          },
        },
        'File:SabbastheSanctified.jpg',
        pdLicense,
      ),
    ).toBe('“Sainte Adélaïde de France” — public domain, via Wikimedia Commons');

    const ccBySa = classifyWikimediaLicense({ LicenseShortName: { value: 'CC BY-SA 4.0' } });
    expect(
      formatPortraitCredit(
        {
          Artist: { value: 'Sailko' },
          ObjectName: { value: 'Statue of Saint John of Matha' },
        },
        'File:San_Giovanni_de_Matha.jpg',
        ccBySa,
      ),
    ).toBe('Statue of Saint John of Matha — Sailko, CC BY-SA 4.0, via Wikimedia Commons');

    const longTitle = 'A'.repeat(260);
    const clamped = formatPortraitCredit(
      { Artist: { value: 'Long Artist Name' }, ObjectName: { value: longTitle } },
      'File:Long.jpg',
      pdLicense,
    );
    expect(clamped.length).toBeLessThanOrEqual(240);
    expect(clamped.endsWith('— public domain, via Wikimedia Commons')).toBe(true);
  });

  it('builds targeted saint queries and verifies relevant Catholic summaries', () => {
    expect(
      buildSaintSearchQueries({
        slug: 'anastasius-i',
        name: 'Saint Anastasius I',
        subtitle: 'Pope and Confessor',
      }),
    ).toEqual(['Saint Anastasius I', 'Pope Anastasius I', 'Anastasius I saint']);

    expect(
      buildSaintSearchQueries({
        slug: 'adelaide',
        name: 'Saint Adelaide',
        subtitle: 'Empress of the Holy Roman Empire',
      }),
    ).toContain('Adelaide of Italy');

    expect(
      isRelevantSaintSummary(
        { slug: 'gatian-of-tours', name: 'Saint Gatian of Tours' },
        'Gatianus of Tours',
        'Saint Gatianus (French: Gatien de Tours) was the first Bishop of Tours, venerated as a Catholic saint.',
      ),
    ).toBe(true);

    expect(
      isRelevantSaintSummary(
        { slug: 'adelaide', name: 'Saint Adelaide' },
        'Adelaide, South Australia',
        'Adelaide is the capital city of South Australia, founded in 1836.',
      ),
    ).toBe(false);

    expect(
      isRelevantSaintSummary(
        { slug: 'adelaide', name: 'Saint Adelaide' },
        'Saint Adelaide',
        'Saint Adelaide may refer to: Adelaide of Italy (931–999), Empress and saint.',
      ),
    ).toBe(false);
  });

  it('scores PD Wikidata portraits highest and rejects/penalizes non-portraits', () => {
    const saint = { slug: 'bibiana', name: 'Saint Bibiana' };

    const pdHero = scorePortraitCandidate({
      saint,
      fileTitle: 'File:Bernini_Santa_Bibiana.jpg',
      source: 'wikidata-p18',
      imageInfo: {
        url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Bernini_Santa_Bibiana.jpg',
        mime: 'image/jpeg',
        size: 800_000,
        width: 900,
        height: 1200,
        extmetadata: {
          LicenseShortName: { value: 'Public domain' },
          Artist: { value: 'Gian Lorenzo Bernini' },
          ObjectName: { value: 'Statue of Saint Bibiana' },
        },
      },
    });

    const ccExterior = scorePortraitCandidate({
      saint,
      fileTitle: 'File:Facade_of_Santa_Bibiana.jpg',
      source: 'commons-search',
      imageInfo: {
        url: 'https://upload.wikimedia.org/wikipedia/commons/b/bc/Facade_of_Santa_Bibiana.jpg',
        mime: 'image/jpeg',
        size: 600_000,
        width: 1200,
        height: 900,
        extmetadata: {
          LicenseShortName: { value: 'CC BY-SA 4.0' },
          Artist: { value: 'Photographer' },
          ImageDescription: { value: 'Exterior facade of the church of Santa Bibiana' },
        },
      },
    });

    expect(pdHero).not.toBeNull();
    expect(ccExterior).not.toBeNull();
    expect(pdHero!.score).toBeGreaterThan(ccExterior!.score);
    expect(buildCommonsFilePageUrl('File:Bernini Santa Bibiana.jpg')).toBe(
      'https://commons.wikimedia.org/wiki/File:Bernini_Santa_Bibiana.jpg',
    );

    const accentedInterior = scorePortraitCandidate({
      saint,
      fileTitle: 'File:Tours_-_Cathédrale_Saint-Gatien_-_Intérieur_-_02.jpg',
      source: 'commons-search',
      imageInfo: {
        url: 'https://upload.wikimedia.org/wikipedia/commons/b/bc/Tours_Cathedrale.jpg',
        mime: 'image/jpeg',
        size: 600_000,
        width: 900,
        height: 1200,
        extmetadata: {
          LicenseShortName: { value: 'CC BY-SA 4.0' },
          Artist: { value: 'Photographer' },
        },
      },
    });
    const stainedGlass = scorePortraitCandidate({
      saint,
      fileTitle: 'File:La_Celle-Guenand_Notre-Dame_Vitrail_357.jpg',
      source: 'commons-search',
      imageInfo: {
        url: 'https://upload.wikimedia.org/wikipedia/commons/c/c3/Vitrail.jpg',
        mime: 'image/jpeg',
        size: 600_000,
        width: 900,
        height: 1200,
        extmetadata: {
          LicenseShortName: { value: 'CC BY-SA 4.0' },
          Artist: { value: 'Photographer' },
        },
      },
    });
    expect(stainedGlass!.score).toBeGreaterThan(accentedInterior!.score);

    // Reject coat of arms and undersized images
    expect(
      scorePortraitCandidate({
        saint,
        fileTitle: 'File:Coat_of_arms_of_Bibiana.jpg',
        source: 'commons-search',
        imageInfo: {
          url: 'https://upload.wikimedia.org/wikipedia/commons/c/cd/Coat_of_arms.jpg',
          mime: 'image/jpeg',
          size: 200_000,
          width: 600,
          height: 600,
          extmetadata: { LicenseShortName: { value: 'Public domain' } },
        },
      }),
    ).toBeNull();

    expect(
      scorePortraitCandidate({
        saint,
        fileTitle: 'File:Tiny_Portrait.jpg',
        source: 'commons-search',
        imageInfo: {
          url: 'https://upload.wikimedia.org/wikipedia/commons/c/cd/Tiny_Portrait.jpg',
          mime: 'image/jpeg',
          size: 20_000,
          width: 220,
          height: 280,
          extmetadata: { LicenseShortName: { value: 'Public domain' } },
        },
      }),
    ).toBeNull();
  });

  it('escapes untrusted metadata in review HTML output', () => {
    const html = renderPortraitReviewHtml([
      {
        slug: 'bibiana',
        name: 'Saint <script>alert(1)</script> Bibiana',
        feastLabel: 'December 2',
        subtitle: 'Virgin & Martyr',
        wikipediaUrl: 'https://en.wikipedia.org/wiki/Saint_Bibiana',
        wikidataId: 'Q258665',
        commonsCategory: 'Saint Bibiana',
        candidates: [
          {
            rank: 1,
            fileTitle: 'File:Santa_Bibiana.jpg',
            source: 'wikidata-p18',
            score: 117,
            width: 900,
            height: 1200,
            licenseLabel: 'public domain',
            licenseTier: 'pd',
            portraitCredit: 'Artist <img onerror="alert(1)"> — public domain, via Wikimedia Commons',
            sourcePageUrl: 'https://commons.wikimedia.org/wiki/File:Santa_Bibiana.jpg',
            localPreviewPath: 'files/bibiana-1.jpg',
          },
        ],
      },
    ]);

    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).not.toContain('<img onerror=');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('--promote=bibiana:1');
  });
});
