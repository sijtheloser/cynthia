import { stripSaintHonorific } from '@/lib/saints/format';
import { decodeHtmlEntities } from '@/lib/saints/mycatholic-parser';

export const ALLOWED_WIKIMEDIA_HOSTS = [
  'en.wikipedia.org',
  'www.wikidata.org',
  'commons.wikimedia.org',
  'upload.wikimedia.org',
  'thumb.wikimedia.org',
] as const;

export const WIKIMEDIA_USER_AGENT =
  'SaintlyPortraitCurator/1.0 (+https://saintly.app; Catholic devotional portrait sourcing)';

export type WikimediaLicenseTier = 'pd' | 'cc0' | 'cc-by' | 'cc-by-sa' | 'rejected';

export interface WikimediaExtMetadataField {
  value?: string | number | null;
}

export type WikimediaExtMetadata = Record<string, WikimediaExtMetadataField | undefined>;

export interface LicenseClassification {
  allowed: boolean;
  tier: WikimediaLicenseTier;
  label: string;
  reason: string | null;
}

export interface WikimediaImageInfo {
  url?: string | null;
  thumburl?: string | null;
  mime?: string | null;
  size?: number | null;
  width?: number | null;
  height?: number | null;
  extmetadata?: WikimediaExtMetadata;
}

export interface SaintLookupTarget {
  slug: string;
  name: string;
  subtitle?: string | null;
  rank?: string | null;
  lived?: string | null;
  feastMonth?: number;
  feastDay?: number;
}

export type PortraitCandidateSource =
  | 'wikidata-p18'
  | 'wikipedia-pageimage'
  | 'commons-category'
  | 'commons-search';

export interface RawPortraitCandidate {
  saint: SaintLookupTarget;
  fileTitle: string;
  source: PortraitCandidateSource;
  imageInfo: WikimediaImageInfo;
}

export interface ScoredPortraitCandidate {
  fileTitle: string;
  source: PortraitCandidateSource;
  score: number;
  width: number;
  height: number;
  mime: string;
  downloadUrl: string;
  sourcePageUrl: string;
  license: LicenseClassification;
  portraitCredit: string;
  portraitAlt: string;
}

export interface PortraitReviewCandidateItem {
  rank: number;
  fileTitle: string;
  source: PortraitCandidateSource;
  score: number;
  width: number;
  height: number;
  licenseLabel: string;
  licenseTier: WikimediaLicenseTier;
  portraitCredit: string;
  sourcePageUrl: string;
  localPreviewPath: string;
}

export interface PortraitReviewSaintEntry {
  slug: string;
  name: string;
  feastLabel: string;
  subtitle: string | null;
  wikipediaUrl: string | null;
  wikidataId: string | null;
  commonsCategory: string | null;
  candidates: PortraitReviewCandidateItem[];
}

const ALLOWED_HOST_SET = new Set<string>(ALLOWED_WIKIMEDIA_HOSTS);
const DIRECT_RASTER_MIMES = new Set<string>(['image/jpeg', 'image/png', 'image/webp']);
const BLOCKED_MIMES = new Set<string>(['image/svg+xml', 'image/gif']);
const MAX_DIRECT_ORIGINAL_BYTES = 10 * 1024 * 1024;
const MAX_FALLBACK_ORIGINAL_BYTES = 14 * 1024 * 1024;
const MAX_DIRECT_ORIGINAL_WIDTH = 1600;
const MIN_PORTRAIT_DIMENSION = 300;
const MAX_CREDIT_LENGTH = 240;

const HARD_REJECT_LICENSE_PATTERNS: readonly RegExp[] = [
  /\bnon[-_\s]?commercial\b/i,
  /(?:^|[-_\s/])nc(?:[-_\s/]|$)/i,
  /\bno[-_\s]?derivatives?\b/i,
  /(?:^|[-_\s/])nd(?:[-_\s/]|$)/i,
  /\bfair\s*use\b/i,
  /\ball\s*rights\s*reserved\b/i,
  /\bnon[-_\s]?free\b/i,
];

const HARD_REJECT_CONTENT_PATTERN =
  /\b(coat of arms|blason|wappen|flag of|locator map|floorplan|ground plan|signature|autograph|logo|wordmark|organigramm|diagram)\b/i;

const POSITIVE_ART_PATTERN =
  /\b(portrait|icon|painting|fresco|statue|stained glass|vitrail|altarpiece|miniature|engraving|mosaic|bust|sculpture|relief|fresque|tableau|dipinto|ritratto|san|saint|santa)\b/i;

const SOFT_NON_PORTRAIT_PATTERN =
  /\b(exterior|facade|aerial|street|plaque|grave|gravestone|headstone|cemetery|tomb|sepulchre|sarcophagus|coin|stamp|medal|map|carte|plan of|church of|cathedral of|cathedrale|basilica of|basilique|eglise|chapelle|interior of|interieur|portal of|nave of|bell tower)\b/i;

const CATHOLIC_SUMMARY_PATTERN =
  /\b(saint|martyr|bishop|pope|catholic|venerated|canonized|canonised|feast day|virgin mary|marian|abbess|abbot|monk|hermit|friar|founder|patriarch|empress|confessor|doctor of the church|archbishop|cardinal|apostle|christian)\b/i;

const NAME_STOPWORDS = new Set<string>([
  'saint',
  'saints',
  'st',
  'blessed',
  'venerable',
  'pope',
  'our',
  'lady',
  'of',
  'the',
  'and',
  'de',
  'di',
  'da',
  'du',
  'van',
  'von',
]);

const UNKNOWN_ARTIST_PATTERN =
  /^(?:(?:unknown(?:\s+(?:artist|author|painter|sculptor|photographer))?)(?:\s+unknown(?:\s+(?:artist|author|painter|sculptor|photographer))?)?|anonymous|anonymus|unidentified|not\s+specified|see\s+file|no\s+machine-readable\s+author\s+provided.*|the\s+original\s+uploader\s+was\b.*|n\/a|-)$/i;

/**
 * Validates that a URL uses HTTPS and points to a permitted Wikimedia/Wikipedia/Wikidata host.
 */
export function isAllowedWikimediaUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && ALLOWED_HOST_SET.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Strips HTML markup from Wikimedia `extmetadata` strings and decodes entities cleanly.
 */
export function stripWikimediaHtml(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  const str = String(raw);
  if (!str.trim()) return '';

  const withoutTags = str
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');

  return decodeHtmlEntities(withoutTags)
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getMetadataString(
  extmetadata: WikimediaExtMetadata | undefined,
  key: string,
): string {
  return stripWikimediaHtml(extmetadata?.[key]?.value);
}

/**
 * Fail-closed license classifier accepting only Public Domain, CC0, CC BY, and CC BY-SA.
 */
export function classifyWikimediaLicense(
  extmetadata: WikimediaExtMetadata | undefined,
): LicenseClassification {
  if (!extmetadata) {
    return {
      allowed: false,
      tier: 'rejected',
      label: 'Unknown',
      reason: 'Missing extmetadata license information.',
    };
  }

  const nonFree = getMetadataString(extmetadata, 'NonFree').toLowerCase();
  if (nonFree === 'true' || nonFree === '1' || nonFree === 'yes') {
    return {
      allowed: false,
      tier: 'rejected',
      label: 'Non-free',
      reason: 'Marked as NonFree in Wikimedia metadata.',
    };
  }

  const shortName = getMetadataString(extmetadata, 'LicenseShortName');
  const licenseCode = getMetadataString(extmetadata, 'License');
  const usageTerms = getMetadataString(extmetadata, 'UsageTerms');
  const restrictions = getMetadataString(extmetadata, 'Restrictions');
  const combined = [shortName, licenseCode, usageTerms, restrictions].filter(Boolean).join(' | ');

  if (!combined) {
    return {
      allowed: false,
      tier: 'rejected',
      label: 'Unknown',
      reason: 'No license fields found in Wikimedia metadata.',
    };
  }

  for (const rejectPattern of HARD_REJECT_LICENSE_PATTERNS) {
    if (rejectPattern.test(combined)) {
      return {
        allowed: false,
        tier: 'rejected',
        label: shortName || licenseCode || 'Restricted',
        reason: `Rejected restricted/non-commercial/fair-use license (${shortName || licenseCode || 'restricted'}).`,
      };
    }
  }

  const primary = [shortName, licenseCode, usageTerms].filter(Boolean).join(' | ');

  if (/\bpublic\s+domain\b/i.test(primary) || /(?:^|[\s|])pd(?:[-_\s|]|$)/i.test(primary)) {
    return {
      allowed: true,
      tier: 'pd',
      label: 'public domain',
      reason: null,
    };
  }

  if (/\bcc0\b/i.test(primary) || /\bcc[-_\s]?zero\b/i.test(primary)) {
    return {
      allowed: true,
      tier: 'cc0',
      label: 'CC0',
      reason: null,
    };
  }

  const ccBySaMatch =
    /\bcc[-_\s]?by[-_\s]?sa(?:[-_\s]?(\d+\.\d+))?/i.exec(shortName) ??
    /\bcc[-_\s]?by[-_\s]?sa(?:[-_\s]?(\d+\.\d+))?/i.exec(licenseCode) ??
    /creative\s+commons\s+attribution[-_\s]+share\s*alike(?:\s+(\d+\.\d+))?/i.exec(usageTerms);
  if (ccBySaMatch) {
    const version = ccBySaMatch[1] ? ` ${ccBySaMatch[1]}` : '';
    return {
      allowed: true,
      tier: 'cc-by-sa',
      label: `CC BY-SA${version}`,
      reason: null,
    };
  }

  const ccByMatch =
    /\bcc[-_\s]?by(?:[-_\s]?(\d+\.\d+))?(?![-_\s]?(?:sa|nc|nd))/i.exec(shortName) ??
    /\bcc[-_\s]?by(?:[-_\s]?(\d+\.\d+))?(?![-_\s]?(?:sa|nc|nd))/i.exec(licenseCode) ??
    /creative\s+commons\s+attribution(?:\s+(\d+\.\d+))?(?!.*share\s*alike)/i.exec(usageTerms);
  if (ccByMatch) {
    const version = ccByMatch[1] ? ` ${ccByMatch[1]}` : '';
    return {
      allowed: true,
      tier: 'cc-by',
      label: `CC BY${version}`,
      reason: null,
    };
  }

  return {
    allowed: false,
    tier: 'rejected',
    label: shortName || licenseCode || 'Unknown',
    reason: `Unsupported or unverified license "${shortName || licenseCode || usageTerms}".`,
  };
}

function isBlockedExtensionUrl(rawUrl: string): boolean {
  try {
    const pathname = new URL(rawUrl).pathname.toLowerCase();
    return pathname.endsWith('.svg') || pathname.endsWith('.gif');
  } catch {
    return true;
  }
}

/**
 * Picks the safest Wikimedia raster download URL, preferring `thumburl` for oversized
 * scans or TIFF masters while avoiding SVGs and animated GIFs.
 */
export function selectBestDownloadUrl(info: WikimediaImageInfo): string | null {
  const mime = (info.mime ?? '').trim().toLowerCase();
  if (mime && (BLOCKED_MIMES.has(mime) || mime.startsWith('video/') || mime.startsWith('audio/') || mime === 'application/pdf')) {
    return null;
  }

  const rawUrl = info.url?.trim() ?? '';
  const thumbUrl = info.thumburl?.trim() ?? '';
  const isDirectRaster = DIRECT_RASTER_MIMES.has(mime);
  const size = typeof info.size === 'number' && Number.isFinite(info.size) ? info.size : null;
  const width = typeof info.width === 'number' && Number.isFinite(info.width) ? info.width : null;

  if (
    isDirectRaster &&
    rawUrl &&
    isAllowedWikimediaUrl(rawUrl) &&
    !isBlockedExtensionUrl(rawUrl) &&
    (size === null || size <= MAX_DIRECT_ORIGINAL_BYTES) &&
    (width === null || width <= MAX_DIRECT_ORIGINAL_WIDTH)
  ) {
    return rawUrl;
  }

  if (thumbUrl && isAllowedWikimediaUrl(thumbUrl) && !isBlockedExtensionUrl(thumbUrl)) {
    return thumbUrl;
  }

  if (
    isDirectRaster &&
    rawUrl &&
    isAllowedWikimediaUrl(rawUrl) &&
    !isBlockedExtensionUrl(rawUrl) &&
    (size === null || size <= MAX_FALLBACK_ORIGINAL_BYTES)
  ) {
    return rawUrl;
  }

  return null;
}

function cleanFileTitleStem(fileTitle: string): string {
  return fileTitle
    .replace(/^File:/i, '')
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function clampCredit(prefix: string, suffix: string): string {
  const full = `${prefix}${suffix}`;
  if (full.length <= MAX_CREDIT_LENGTH) {
    return full;
  }

  const budget = Math.max(20, MAX_CREDIT_LENGTH - suffix.length - 1);
  const trimmedPrefix = prefix.slice(0, budget).replace(/[\s,;:-]+$/, '');
  return `${trimmedPrefix}…${suffix}`;
}

/**
 * Formats a concise Wikimedia attribution string matching SAINTLY's `seed-data.ts` style.
 */
export function formatPortraitCredit(
  extmetadata: WikimediaExtMetadata | undefined,
  fileTitle: string,
  license: LicenseClassification,
): string {
  const rawArtist = getMetadataString(extmetadata, 'Artist');
  const artist =
    rawArtist && !UNKNOWN_ARTIST_PATTERN.test(rawArtist)
      ? rawArtist.replace(/\s*\([^)]*user[^)]*\)/gi, '').trim()
      : '';

  const rawTitle =
    getMetadataString(extmetadata, 'ObjectName') ||
    cleanFileTitleStem(fileTitle) ||
    'Portrait';
  const cleanedQuickStatements = rawTitle
    .replace(/\s*\b(?:title|label)\s+QS:[\s\S]*$/i, '')
    .replace(/^(?:French|German|Italian|Spanish|Latin|English|Portuguese|Dutch):\s*/i, '')
    .trim();
  const title = (cleanedQuickStatements || cleanFileTitleStem(fileTitle) || 'Portrait')
    .replace(/^["“]|["”]$/g, '')
    .trim();

  if (license.tier === 'pd' || license.tier === 'cc0') {
    const suffix = ` — ${license.label}, via Wikimedia Commons`;
    const prefix = artist ? `${artist}, “${title}”` : `“${title}”`;
    return clampCredit(prefix, suffix);
  }

  const suffix = artist
    ? ` — ${artist}, ${license.label}, via Wikimedia Commons`
    : ` — ${license.label}, via Wikimedia Commons`;
  return clampCredit(title, suffix);
}

/**
 * Builds deduplicated Wikimedia/Wikipedia search queries for a saint record.
 */
export function buildSaintSearchQueries(saint: SaintLookupTarget): string[] {
  const queries: string[] = [];
  const push = (value: string) => {
    const cleaned = value.replace(/\s+/g, ' ').trim();
    if (cleaned && !queries.includes(cleaned)) {
      queries.push(cleaned);
    }
  };

  const fullName = saint.name.trim();
  const shortName = stripSaintHonorific(fullName);
  const subtitle = (saint.subtitle ?? '').trim();

  push(fullName);

  if (/\bpope\b/i.test(subtitle) && !/\bpope\b/i.test(fullName)) {
    push(`Pope ${shortName}`);
  }
  if (/\bempress\b/i.test(subtitle) && !/\bempress\b/i.test(fullName)) {
    push(`Empress ${shortName}`);
    push(`${shortName} of Italy`);
  }
  if (/\bqueen\b/i.test(subtitle) && !/\bqueen\b/i.test(fullName)) {
    push(`Queen ${shortName}`);
  }
  if (/\bking\b/i.test(subtitle) && !/\bking\b/i.test(fullName)) {
    push(`King ${shortName}`);
  }

  if (shortName && !/^saint\s+/i.test(fullName) && !/^our lady\b/i.test(fullName)) {
    push(`Saint ${shortName}`);
  }

  if (shortName && shortName.toLowerCase() !== fullName.toLowerCase()) {
    push(`${shortName} saint`);
  }

  return queries.slice(0, 4);
}

function normalizeAsciiTokens(value: string): string[] {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3 && !NAME_STOPWORDS.has(token));
}

/**
 * Verifies that a Wikipedia page title and lead extract actually describe the target saint
 * rather than an unrelated place or homonymous person.
 */
export function isRelevantSaintSummary(
  saint: SaintLookupTarget,
  pageTitle: string,
  extract: string,
): boolean {
  if (/\(disambiguation\)/i.test(pageTitle) || /\bmay refer to\b/i.test(extract)) {
    return false;
  }

  const combinedText = `${pageTitle} ${extract}`.trim();
  if (!combinedText || !CATHOLIC_SUMMARY_PATTERN.test(combinedText)) {
    return false;
  }

  const saintTokens = normalizeAsciiTokens(stripSaintHonorific(saint.name));
  if (saintTokens.length === 0) {
    return true;
  }

  const targetTokens = normalizeAsciiTokens(combinedText);
  return saintTokens.some((saintToken) =>
    targetTokens.some((candidateToken) => {
      if (candidateToken === saintToken) return true;
      const prefixLen = Math.min(5, saintToken.length, candidateToken.length);
      return (
        prefixLen >= 5 &&
        (candidateToken.startsWith(saintToken.slice(0, prefixLen)) ||
          saintToken.startsWith(candidateToken.slice(0, prefixLen)))
      );
    }),
  );
}

export function buildCommonsFilePageUrl(fileTitle: string): string {
  const normalizedTitle = fileTitle.startsWith('File:') ? fileTitle : `File:${fileTitle}`;
  const encodedPath = normalizedTitle
    .replace(/ /g, '_')
    .split(':')
    .map((part) => encodeURIComponent(part))
    .join(':');
  return `https://commons.wikimedia.org/wiki/${encodedPath}`;
}

/**
 * Scores and filters a Wikimedia image candidate for portrait suitability and open licensing.
 */
export function scorePortraitCandidate(
  candidate: RawPortraitCandidate,
): ScoredPortraitCandidate | null {
  const { saint, fileTitle, source, imageInfo } = candidate;
  const license = classifyWikimediaLicense(imageInfo.extmetadata);
  if (!license.allowed) {
    return null;
  }

  const downloadUrl = selectBestDownloadUrl(imageInfo);
  if (!downloadUrl) {
    return null;
  }

  const width = typeof imageInfo.width === 'number' ? imageInfo.width : 0;
  const height = typeof imageInfo.height === 'number' ? imageInfo.height : 0;
  if (width < MIN_PORTRAIT_DIMENSION || height < MIN_PORTRAIT_DIMENSION) {
    return null;
  }

  const aspectRatio = width / height;
  if (aspectRatio < 0.35 || aspectRatio > 2.2) {
    return null;
  }

  const description = getMetadataString(imageInfo.extmetadata, 'ImageDescription');
  const objectName = getMetadataString(imageInfo.extmetadata, 'ObjectName');
  const descriptorText = `${cleanFileTitleStem(fileTitle)} ${objectName} ${description}`;
  const normalizedDescriptor = descriptorText
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');

  if (HARD_REJECT_CONTENT_PATTERN.test(normalizedDescriptor)) {
    return null;
  }

  let score = 0;

  switch (license.tier) {
    case 'pd':
      score += 40;
      break;
    case 'cc0':
      score += 36;
      break;
    case 'cc-by':
      score += 22;
      break;
    case 'cc-by-sa':
      score += 16;
      break;
    default:
      return null;
  }

  switch (source) {
    case 'wikidata-p18':
      score += 35;
      break;
    case 'wikipedia-pageimage':
      score += 30;
      break;
    case 'commons-category':
      score += 18;
      break;
    case 'commons-search':
      score += 10;
      break;
  }

  if (aspectRatio >= 0.55 && aspectRatio <= 1.25) {
    score += 20;
  } else if (aspectRatio >= 0.45 && aspectRatio <= 1.5) {
    score += 8;
  }

  const minSide = Math.min(width, height);
  if (minSide >= 600) {
    score += 12;
  } else if (minSide >= 450) {
    score += 6;
  }

  if (POSITIVE_ART_PATTERN.test(normalizedDescriptor)) {
    score += 10;
  }
  if (SOFT_NON_PORTRAIT_PATTERN.test(normalizedDescriptor)) {
    score -= 35;
  }

  return {
    fileTitle,
    source,
    score,
    width,
    height,
    mime: (imageInfo.mime ?? 'image/jpeg').toLowerCase(),
    downloadUrl,
    sourcePageUrl: buildCommonsFilePageUrl(fileTitle),
    license,
    portraitCredit: formatPortraitCredit(imageInfo.extmetadata, fileTitle, license),
    portraitAlt: `Portrait of ${saint.name}`.slice(0, 240),
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates a self-contained HTML contact sheet for visually inspecting candidate crops and licenses.
 */
export function renderPortraitReviewHtml(
  entries: readonly PortraitReviewSaintEntry[],
): string {
  const defaultPromotions = entries
    .filter((entry) => entry.candidates.length > 0)
    .map((entry) => `${entry.slug}:${entry.candidates[0].rank}`)
    .join(',');

  const cardsHtml = entries
    .map((entry) => {
      const candidatesHtml =
        entry.candidates.length > 0
          ? entry.candidates
              .map(
                (candidate) => `
          <article class="candidate">
            <div class="candidate-head">
              <span class="badge">#${candidate.rank} · Score ${candidate.score}</span>
              <span class="badge license">${escapeHtml(candidate.licenseLabel)}</span>
            </div>
            <div class="crops">
              <div class="crop-hero">
                <img src="${escapeHtml(candidate.localPreviewPath)}" alt="${escapeHtml(entry.name)} hero crop" />
                <span>4:5 Hero</span>
              </div>
              <div class="crop-thumb">
                <img src="${escapeHtml(candidate.localPreviewPath)}" alt="${escapeHtml(entry.name)} thumb crop" />
                <span>1:1 Thumb</span>
              </div>
            </div>
            <p class="meta">${candidate.width}×${candidate.height}px · ${escapeHtml(candidate.source)}</p>
            <p class="credit">${escapeHtml(candidate.portraitCredit)}</p>
            <p class="links">
              <a href="${escapeHtml(candidate.sourcePageUrl)}" target="_blank" rel="noopener noreferrer">Wikimedia Commons</a>
            </p>
            <code>npm run find:portraits -- --promote=${escapeHtml(entry.slug)}:${candidate.rank}</code>
          </article>`,
              )
              .join('\n')
          : `<p class="empty">No verified open-licensed portrait candidates found — keep on Marian monogram fallback.</p>`;

      return `
      <section class="saint-block">
        <header class="saint-header">
          <div>
            <p class="feast">${escapeHtml(entry.feastLabel)} · <code>${escapeHtml(entry.slug)}</code></p>
            <h2>${escapeHtml(entry.name)}</h2>
            ${entry.subtitle ? `<p class="subtitle">${escapeHtml(entry.subtitle)}</p>` : ''}
          </div>
          <div class="header-links">
            ${entry.wikipediaUrl ? `<a href="${escapeHtml(entry.wikipediaUrl)}" target="_blank" rel="noopener noreferrer">Wikipedia</a>` : ''}
            ${entry.wikidataId ? `<a href="https://www.wikidata.org/wiki/${escapeHtml(entry.wikidataId)}" target="_blank" rel="noopener noreferrer">${escapeHtml(entry.wikidataId)}</a>` : ''}
          </div>
        </header>
        <div class="candidate-grid">
          ${candidatesHtml}
        </div>
      </section>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>SAINTLY Portrait Candidate Review</title>
  <style>
    :root { color-scheme: light; font-family: system-ui, -apple-system, sans-serif; }
    body { margin: 0; padding: 24px; background: #f5f8fc; color: #0d1e38; }
    main { max-width: 1120px; margin: 0 auto; display: grid; gap: 24px; }
    .topbar, .saint-block { background: #fff; border: 1px solid rgba(10,42,89,0.12); border-radius: 16px; padding: 20px; }
    .saint-header { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; border-bottom: 1px solid rgba(10,42,89,0.1); padding-bottom: 12px; margin-bottom: 16px; }
    h1, h2 { margin: 4px 0; font-family: Georgia, serif; }
    .feast { margin: 0; font-size: 12px; font-weight: 700; color: #8a6314; text-transform: uppercase; letter-spacing: 0.06em; }
    .subtitle { margin: 4px 0 0; color: #4e637e; font-size: 14px; }
    .header-links { display: flex; gap: 12px; font-size: 13px; }
    .candidate-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 16px; }
    .candidate { border: 1px solid rgba(10,42,89,0.12); border-radius: 12px; padding: 12px; background: #f9fbfe; display: grid; gap: 8px; }
    .candidate-head { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .badge { font-size: 12px; font-weight: 600; padding: 3px 8px; border-radius: 999px; background: #eaf0f8; color: #0a2a59; }
    .badge.license { background: rgba(214,166,68,0.2); color: #8a6314; }
    .crops { display: flex; gap: 10px; align-items: flex-end; }
    .crop-hero, .crop-thumb { display: grid; gap: 4px; font-size: 11px; color: #4e637e; }
    .crop-hero img { width: 140px; height: 175px; object-fit: cover; object-position: 50% 20%; border-radius: 10px; background: #0a2a59; }
    .crop-thumb img { width: 72px; height: 72px; object-fit: cover; object-position: 50% 20%; border-radius: 10px; background: #0a2a59; }
    .meta, .credit, .links { margin: 0; font-size: 12px; line-height: 1.4; }
    .credit { color: #2b3f5c; }
    code { display: block; font-size: 11px; padding: 6px 8px; border-radius: 8px; background: #eef3f9; overflow-x: auto; }
    .empty { color: #4e637e; font-size: 14px; margin: 0; }
  </style>
</head>
<body>
  <main>
    <section class="topbar">
      <h1>SAINTLY Portrait Candidate Review</h1>
      <p>Review likeness, 4:5 / 1:1 framing, and attribution below before promoting approved files into <code>imports/portraits/</code>.</p>
      ${defaultPromotions ? `<code>npm run find:portraits -- --promote=${escapeHtml(defaultPromotions)}</code>` : ''}
    </section>
    ${cardsHtml}
  </main>
</body>
</html>
`;
}
