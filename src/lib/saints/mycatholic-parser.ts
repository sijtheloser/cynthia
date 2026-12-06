import { z } from 'zod';
import { getSaintTeaser, slugifySaintName } from '@/lib/saints/format';
import { isValidMonthDay } from '@/lib/saints/rotation';
import { SLUG_PATTERN } from '@/lib/saints/schemas';
import type { SeedSaintPrayer } from '@/lib/saints/seed-data';

export interface LiturgicalIndexEntry {
  month: number;
  day: number;
  title: string;
  url: string;
}

export interface SaintPageParseMeta {
  url: string;
  month?: number;
  day?: number;
  title?: string;
}

export interface ParsedMyCatholicSaint {
  name: string;
  slug: string;
  feastMonth: number;
  feastDay: number;
  rank: string | null;
  subtitle: string | null;
  lived: string | null;
  patronOf: string[];
  honours: string | null;
  teaser: string | null;
  background: string;
  life: string[];
  messageQuote: string | null;
  messageSource: string | null;
  closingPrayer: SeedSaintPrayer | null;
  portraitUrl: string | null;
  sourceUrl: string;
}

export interface AntiBotCheckResult {
  blocked: boolean;
  reason: string | null;
}

const MONTH_NAME_TO_NUMBER: Readonly<Record<string, number>> = {
  january: 1,
  jan: 1,
  february: 2,
  feb: 2,
  march: 3,
  mar: 3,
  april: 4,
  apr: 4,
  may: 5,
  june: 6,
  jun: 6,
  july: 7,
  jul: 7,
  august: 8,
  aug: 8,
  september: 9,
  sept: 9,
  sep: 9,
  october: 10,
  oct: 10,
  november: 11,
  nov: 11,
  december: 12,
  dec: 12,
};

const MONTH_REGEX_PART =
  'january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec';

/**
 * Canonical slug aliases preserving bundled seed links (`joseph`, `anthony`, `padre-pio`,
 * `therese`, `francis`) and aligning major saints/Marian feasts with curated novenas & prayers.
 */
export const CANONICAL_SAINT_SLUG_ALIASES: Readonly<Record<string, string>> = {
  // Five bundled prototype saints (must stay stable for existing routes & E2E tests)
  joseph: 'joseph',
  'saint-joseph': 'joseph',
  'joseph-husband-of-mary': 'joseph',
  'joseph-husband-of-the-blessed-virgin-mary': 'joseph',
  'joseph-spouse-of-the-blessed-virgin-mary': 'joseph',
  anthony: 'anthony',
  'anthony-of-padua': 'anthony',
  'antony-of-padua': 'anthony',
  'saint-anthony-of-padua': 'anthony',
  'saint-antony-of-padua': 'anthony',
  'padre-pio': 'padre-pio',
  'pio-of-pietrelcina': 'padre-pio',
  'pio-of-pietrelcina-padre-pio': 'padre-pio',
  'saint-pio-of-pietrelcina': 'padre-pio',
  'saint-padre-pio': 'padre-pio',
  therese: 'therese',
  'therese-of-lisieux': 'therese',
  'therese-of-the-child-jesus': 'therese',
  'therese-of-the-child-jesus-and-the-holy-face': 'therese',
  'saint-therese-of-lisieux': 'therese',
  francis: 'francis',
  'francis-of-assisi': 'francis',
  'saint-francis-of-assisi': 'francis',

  // Major curated saints & Marian feasts
  'jude-thaddeus': 'jude-thaddeus',
  jude: 'jude-thaddeus',
  'jude-the-apostle': 'jude-thaddeus',
  'simon-and-jude': 'jude-thaddeus',
  'rita-of-cascia': 'rita-of-cascia',
  rita: 'rita-of-cascia',
  patrick: 'patrick',
  'patrick-of-ireland': 'patrick',
  'teresa-of-avila': 'teresa-of-avila',
  'teresa-of-jesus': 'teresa-of-avila',
  'teresa-of-jesus-of-avila': 'teresa-of-avila',
  'thomas-aquinas': 'thomas-aquinas',
  augustine: 'augustine',
  'augustine-of-hippo': 'augustine',
  monica: 'monica',
  'monica-of-hippo': 'monica',
  'clare-of-assisi': 'clare-of-assisi',
  clare: 'clare-of-assisi',
  'maximilian-kolbe': 'maximilian-kolbe',
  'maximilian-mary-kolbe': 'maximilian-kolbe',
  'maximilian-maria-kolbe': 'maximilian-kolbe',
  'michael-the-archangel': 'michael-the-archangel',
  'michael-gabriel-and-raphael': 'michael-the-archangel',
  'michael-gabriel-and-raphael-archangels': 'michael-the-archangel',
  'ignatius-of-loyola': 'ignatius-of-loyola',
  benedict: 'benedict',
  'benedict-of-nursia': 'benedict',
  'our-lady-of-lourdes': 'our-lady-of-lourdes',
  'our-lady-of-fatima': 'our-lady-of-fatima',
  'our-lady-of-guadalupe': 'our-lady-of-guadalupe',
};

const NAMED_HTML_ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  middot: '·',
  bull: '•',
  copy: '©',
  reg: '®',
  trade: '™',
  eacute: 'é',
  egrave: 'è',
  ecirc: 'ê',
  euml: 'ë',
  aacute: 'á',
  agrave: 'à',
  acirc: 'â',
  auml: 'ä',
  atilde: 'ã',
  iacute: 'í',
  igrave: 'ì',
  icirc: 'î',
  iuml: 'ï',
  oacute: 'ó',
  ograve: 'ò',
  ocirc: 'ô',
  ouml: 'ö',
  otilde: 'õ',
  uacute: 'ú',
  ugrave: 'ù',
  ucirc: 'û',
  uuml: 'ü',
  ntilde: 'ñ',
  ccedil: 'ç',
  Eacute: 'É',
  Aacute: 'Á',
  Iacute: 'Í',
  Oacute: 'Ó',
  Uacute: 'Ú',
  Ntilde: 'Ñ',
  Ccedil: 'Ç',
};

const LEADING_SAINT_TITLE_PREFIXES: readonly RegExp[] = [
  /^Pope\s+Saint\s+/i,
  /^Pope\s+St\.?\s+/i,
  /^Saints\s+/i,
  /^Sts\.?\s+/i,
  /^Saint\s+/i,
  /^St\.?\s+/i,
  /^Blessed\s+/i,
  /^Bl\.?\s+/i,
  /^Venerable\s+/i,
  /^Ven\.?\s+/i,
];

const RANK_PATTERNS: readonly { pattern: RegExp; label: string }[] = [
  { pattern: /\bOptional\s+Memorial\b/i, label: 'Optional Memorial' },
  { pattern: /\bSolemnity\b/i, label: 'Solemnity' },
  { pattern: /\bMemorial\b/i, label: 'Memorial' },
  { pattern: /\bFeast\b/i, label: 'Feast' },
];

const IGNORED_IMAGE_HINTS =
  /(?:logo|icon|favicon|avatar|gravatar|emoji|smiley|spinner|banner-ad|pixel|spacer|placeholder|button|share|facebook|twitter|instagram|youtube|pinterest|apple-touch|\.svg(?:\?|$))/i;

const BOILERPLATE_LINE_PATTERNS: readonly RegExp[] = [
  /^table of contents$/i,
  /^share this/i,
  /^related posts?$/i,
  /^more saints/i,
  /^saints of the liturgical year$/i,
  /^copyright\s*©?/i,
  /^all rights reserved/i,
  /^subscribe/i,
  /^donate/i,
  /^leave a reply/i,
  /^previous post/i,
  /^next post/i,
  /^home\s*[›»>]/i,
  /^my catholic life!?$/i,
];

/**
 * Decodes standard named, decimal, and hexadecimal HTML entities.
 */
export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (match, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const codePoint = Number.parseInt(entity.slice(2), 16);
      if (Number.isFinite(codePoint) && codePoint > 0 && codePoint <= 0x10ffff) {
        try {
          return String.fromCodePoint(codePoint);
        } catch {
          return match;
        }
      }
      return match;
    }

    if (entity.startsWith('#')) {
      const codePoint = Number.parseInt(entity.slice(1), 10);
      if (Number.isFinite(codePoint) && codePoint > 0 && codePoint <= 0x10ffff) {
        try {
          return String.fromCodePoint(codePoint);
        } catch {
          return match;
        }
      }
      return match;
    }

    return NAMED_HTML_ENTITIES[entity] ?? match;
  });
}

/**
 * Removes script/style/svg blocks and remaining HTML tags, decoding entities cleanly.
 */
export function stripHtmlTags(html: string): string {
  const withoutNoise = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|iframe)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|blockquote|tr|section|article)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  return decodeHtmlEntities(withoutNoise)
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeInlineText(input: string): string {
  return stripHtmlTags(input).replace(/\s+/g, ' ').trim();
}

function stripLeadingDatePrefix(title: string): string {
  const datePrefixRegex = new RegExp(
    `^(?:(?:${MONTH_REGEX_PART})\\.?\\s+\\d{1,2}|\\d{1,2}\\s+(?:${MONTH_REGEX_PART})\\.?)(?:\\s*[:—–\\-\\.]\\s*|\\s+)`,
    'i',
  );
  const cleaned = title.replace(datePrefixRegex, '').trim();
  const numericDayPrefix = cleaned.replace(/^\d{1,2}\s*[:—–\-.]\s*/, '').trim();
  return numericDayPrefix || title.trim();
}

function stripLeadingSaintPrefix(name: string): string {
  let result = name.trim();
  for (const prefix of LEADING_SAINT_TITLE_PREFIXES) {
    if (prefix.test(result)) {
      result = result.replace(prefix, '').trim();
      break;
    }
  }
  return result || name.trim();
}

function stripTrailingRank(text: string): { cleaned: string; rank: string | null } {
  let rank: string | null = null;
  let cleaned = text.trim();

  for (const candidate of RANK_PATTERNS) {
    const trailingRegex = new RegExp(
      `(?:\\s*[—–\\-,|·]\\s*|\\s*\\(\\s*)${candidate.pattern.source}(?:\\s*\\))?\\s*$`,
      'i',
    );
    if (trailingRegex.test(cleaned)) {
      rank = candidate.label;
      cleaned = cleaned.replace(trailingRegex, '').trim();
      break;
    }
  }

  return { cleaned, rank };
}

/**
 * Resolves a saint title or display name to its canonical SAINTLY slug, preserving
 * bundled seed slugs (`joseph`, `anthony`, `padre-pio`, `therese`, `francis`) and
 * aligning major saints with curated novenas/prayers.
 */
export function resolveCanonicalSaintSlug(rawName: string): string {
  const withoutDate = stripLeadingDatePrefix(decodeHtmlEntities(rawName).trim());
  const { cleaned: withoutRank } = stripTrailingRank(withoutDate);

  // Extract parenthetical alternate names (e.g. "Saint Pio of Pietrelcina (Padre Pio)")
  const parenMatches = Array.from(withoutRank.matchAll(/\(([^)]+)\)/g)).map((m) =>
    m[1]?.trim() ?? '',
  );
  const withoutParens = withoutRank.replace(/\s*\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  const beforeCommaOrDash = withoutParens.split(/\s*(?:,|—|–|\s-\s|\|)\s*/)[0]?.trim() ?? withoutParens;

  const candidates: string[] = [];
  const pushCandidate = (value: string) => {
    const slug = slugifySaintName(value);
    if (slug && !candidates.includes(slug)) {
      candidates.push(slug);
    }
  };

  // Preserve "Our Lady of ..." before checking stripped forms
  pushCandidate(withoutParens);
  pushCandidate(stripLeadingSaintPrefix(withoutParens));
  pushCandidate(beforeCommaOrDash);
  pushCandidate(stripLeadingSaintPrefix(beforeCommaOrDash));
  for (const paren of parenMatches) {
    pushCandidate(paren);
    pushCandidate(stripLeadingSaintPrefix(paren));
  }

  for (const candidate of candidates) {
    const alias = CANONICAL_SAINT_SLUG_ALIASES[candidate];
    if (alias) {
      return alias;
    }
  }

  // Fallback: prefer stripped base name (keeping "Our Lady of ..." intact)
  const fallbackSource = /^our\s+lady\b/i.test(beforeCommaOrDash)
    ? beforeCommaOrDash
    : stripLeadingSaintPrefix(beforeCommaOrDash);
  const fallbackSlug = slugifySaintName(fallbackSource).slice(0, 120).replace(/-+$/, '');

  return SLUG_PATTERN.test(fallbackSlug) ? fallbackSlug : 'saint';
}

/**
 * Detects HTTP 403/429 rate-limits, Cloudflare interstitials, or CAPTCHA challenges
 * so the importer stops cleanly without ever attempting to bypass anti-bot gates.
 */
export function detectAntiBotChallenge(status: number, html: string): AntiBotCheckResult {
  if (status === 429) {
    return {
      blocked: true,
      reason: 'HTTP 429 Too Many Requests — rate limited by the remote server.',
    };
  }

  if (status === 403) {
    return {
      blocked: true,
      reason: 'HTTP 403 Forbidden — access blocked or anti-bot protection active.',
    };
  }

  const lowered = html.toLowerCase();
  const markers: readonly { needle: string; reason: string }[] = [
    { needle: 'cdn-cgi/challenge-platform', reason: 'Cloudflare challenge page detected.' },
    { needle: 'cf-browser-verification', reason: 'Cloudflare browser verification detected.' },
    { needle: 'cf-challenge', reason: 'Cloudflare anti-bot challenge detected.' },
    { needle: 'cf-turnstile', reason: 'Cloudflare Turnstile verification gate detected.' },
    { needle: 'attention required! | cloudflare', reason: 'Cloudflare access block detected.' },
    { needle: '<title>just a moment', reason: 'Cloudflare interstitial challenge detected.' },
    { needle: 'g-recaptcha', reason: 'reCAPTCHA verification gate detected.' },
    { needle: 'h-captcha', reason: 'hCaptcha verification gate detected.' },
    { needle: 'verify you are human', reason: 'Human verification anti-bot gate detected.' },
    { needle: 'are you a robot', reason: 'Anti-bot robot challenge detected.' },
    { needle: 'bot detection', reason: 'Bot detection interstitial encountered.' },
  ];

  for (const marker of markers) {
    if (lowered.includes(marker.needle)) {
      return { blocked: true, reason: marker.reason };
    }
  }

  if (status === 503 && (lowered.includes('cloudflare') || lowered.includes('ddos'))) {
    return {
      blocked: true,
      reason: 'HTTP 503 anti-bot / DDoS interstitial detected.',
    };
  }

  return { blocked: false, reason: null };
}

function extractMonthDayFromText(
  text: string,
  fallbackMonth?: number,
): { month: number; day: number } | null {
  const monthFirst = new RegExp(`\\b(${MONTH_REGEX_PART})\\.?\\s+(\\d{1,2})\\b`, 'i');
  const matchMonthFirst = text.match(monthFirst);
  if (matchMonthFirst) {
    const month = MONTH_NAME_TO_NUMBER[matchMonthFirst[1].toLowerCase()];
    const day = Number.parseInt(matchMonthFirst[2], 10);
    if (month && isValidMonthDay(month, day)) {
      return { month, day };
    }
  }

  const dayFirst = new RegExp(`\\b(\\d{1,2})\\s+(${MONTH_REGEX_PART})\\.?\\b`, 'i');
  const matchDayFirst = text.match(dayFirst);
  if (matchDayFirst) {
    const day = Number.parseInt(matchDayFirst[1], 10);
    const month = MONTH_NAME_TO_NUMBER[matchDayFirst[2].toLowerCase()];
    if (month && isValidMonthDay(month, day)) {
      return { month, day };
    }
  }

  if (fallbackMonth) {
    const leadingDay = text.trim().match(/^(\d{1,2})(?:\s*[:—–\-.]|\s+)/);
    if (leadingDay) {
      const day = Number.parseInt(leadingDay[1], 10);
      if (isValidMonthDay(fallbackMonth, day)) {
        return { month: fallbackMonth, day };
      }
    }
  }

  return null;
}

function extractMonthDayFromUrl(rawUrl: string): { month: number; day: number } | null {
  let pathname = rawUrl;
  try {
    pathname = new URL(rawUrl).pathname;
  } catch {
    pathname = rawUrl;
  }

  const slugDateRegex = new RegExp(`(?:^|\\/)(${MONTH_REGEX_PART})[-_]+(\\d{1,2})(?:[-_\\/]|$)`, 'i');
  const match = pathname.match(slugDateRegex);
  if (match) {
    const month = MONTH_NAME_TO_NUMBER[match[1].toLowerCase()];
    const day = Number.parseInt(match[2], 10);
    if (month && isValidMonthDay(month, day)) {
      return { month, day };
    }
  }

  const numericMatch = pathname.match(/(?:^|\/)(\d{2})-(\d{2})-/);
  if (numericMatch) {
    const month = Number.parseInt(numericMatch[1], 10);
    const day = Number.parseInt(numericMatch[2], 10);
    if (isValidMonthDay(month, day)) {
      return { month, day };
    }
  }

  return null;
}

function isLikelySaintDetailUrl(urlObj: URL): boolean {
  if (urlObj.protocol !== 'https:' && urlObj.protocol !== 'http:') {
    return false;
  }

  const normalizedPath = urlObj.pathname.replace(/\/+$/, '').toLowerCase();
  if (!normalizedPath || normalizedPath === '/saints' || normalizedPath === '/saints/saints-of-the-liturgical-year') {
    return false;
  }

  if (
    normalizedPath.includes('/category/') ||
    normalizedPath.includes('/tag/') ||
    normalizedPath.includes('/page/') ||
    normalizedPath.includes('/wp-content/') ||
    normalizedPath.includes('/wp-admin/')
  ) {
    return false;
  }

  return (
    normalizedPath.includes('/saints-of-the-liturgical-year/') ||
    normalizedPath.includes('/saints/')
  );
}

/**
 * Parses the `mycatholic.life` liturgical-year saints index page into sorted
 * `{ month, day, title, url }` calendar entries.
 */
export function parseLiturgicalIndexHtml(
  html: string,
  baseUrl = 'https://mycatholic.life',
): LiturgicalIndexEntry[] {
  const entries: LiturgicalIndexEntry[] = [];
  const seenUrls = new Set<string>();

  let activeHeadingMonth: number | undefined;
  const tokenRegex =
    /<(h[1-6])\b[^>]*>([\s\S]*?)<\/\1>|<a\b[^>]*href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;

  for (const match of html.matchAll(tokenRegex)) {
    const headingTag = match[1];
    if (headingTag) {
      const headingText = normalizeInlineText(match[2] ?? '').toLowerCase();
      const monthHeadingMatch = headingText.match(new RegExp(`^(${MONTH_REGEX_PART})\\b`, 'i'));
      if (monthHeadingMatch) {
        activeHeadingMonth = MONTH_NAME_TO_NUMBER[monthHeadingMatch[1].toLowerCase()];
      }
      continue;
    }

    const rawHref = decodeHtmlEntities((match[3] ?? match[4] ?? match[5] ?? '').trim());
    const rawAnchorText = normalizeInlineText(match[6] ?? '');
    if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('javascript:')) {
      continue;
    }

    let resolvedUrl: URL;
    try {
      resolvedUrl = new URL(rawHref, baseUrl);
      resolvedUrl.hash = '';
    } catch {
      continue;
    }

    if (!isLikelySaintDetailUrl(resolvedUrl)) {
      continue;
    }

    const dateInfo =
      extractMonthDayFromText(rawAnchorText, activeHeadingMonth) ??
      extractMonthDayFromUrl(resolvedUrl.toString());

    if (!dateInfo) {
      continue;
    }

    const canonicalUrlKey = resolvedUrl.toString().replace(/\/+$/, '').toLowerCase();
    if (seenUrls.has(canonicalUrlKey)) {
      continue;
    }

    const cleanedTitle = stripLeadingDatePrefix(rawAnchorText);
    const fallbackSlugTitle = resolvedUrl.pathname
      .split('/')
      .filter(Boolean)
      .pop()
      ?.replace(new RegExp(`^(?:${MONTH_REGEX_PART})[-_]+\\d{1,2}[-_]*`, 'i'), '')
      .replace(/[-_]+/g, ' ')
      .trim();

    const title = cleanedTitle || fallbackSlugTitle || '';
    if (!title || title.length < 2) {
      continue;
    }

    seenUrls.add(canonicalUrlKey);
    entries.push({
      month: dateInfo.month,
      day: dateInfo.day,
      title,
      url: resolvedUrl.toString(),
    });
  }

  return entries.sort((a, b) => {
    if (a.month !== b.month) return a.month - b.month;
    if (a.day !== b.day) return a.day - b.day;
    return a.title.localeCompare(b.title);
  });
}

function extractMetaContent(html: string, attrName: 'property' | 'name', attrValue: string): string | null {
  const escaped = attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patternA = new RegExp(
    `<meta\\b[^>]*${attrName}\\s*=\\s*["']${escaped}["'][^>]*content\\s*=\\s*["']([^"']+)["'][^>]*>`,
    'i',
  );
  const patternB = new RegExp(
    `<meta\\b[^>]*content\\s*=\\s*["']([^"']+)["'][^>]*${attrName}\\s*=\\s*["']${escaped}["'][^>]*>`,
    'i',
  );

  const match = html.match(patternA) ?? html.match(patternB);
  if (!match?.[1]) {
    return null;
  }
  const value = decodeHtmlEntities(match[1]).replace(/\s+/g, ' ').trim();
  return value || null;
}

function extractMainContentHtml(html: string): string {
  const withoutChrome = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|iframe|nav|footer|aside)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');

  const entryContentMatch = withoutChrome.match(
    /<div\b[^>]*class\s*=\s*["'][^"']*(?:entry-content|post-content|article-content|td-post-content)[^"']*["'][^>]*>([\s\S]*?)<\/div>\s*(?:<footer|<section\b[^>]*comments|<div\b[^>]*class\s*=\s*["'][^"']*(?:comments|related|share|post-nav|entry-footer)|<\/article|<\/main)/i,
  );
  if (entryContentMatch?.[1]) {
    return entryContentMatch[1];
  }

  const articleMatch = withoutChrome.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
  if (articleMatch?.[1]) {
    return articleMatch[1];
  }

  const mainMatch = withoutChrome.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  if (mainMatch?.[1]) {
    return mainMatch[1];
  }

  const bodyMatch = withoutChrome.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  return bodyMatch?.[1] ?? withoutChrome;
}

function splitNameAndSubtitle(rawHeading: string): {
  name: string;
  subtitle: string | null;
  rank: string | null;
} {
  const withoutSiteSuffix = rawHeading
    .replace(/\s*[|\-–—]\s*My Catholic Life!?.*$/i, '')
    .trim();
  const withoutDate = stripLeadingDatePrefix(withoutSiteSuffix);
  const { cleaned, rank } = stripTrailingRank(withoutDate);

  // Split on em-dash / en-dash / comma (e.g. "Saint Joseph, Husband of Mary")
  const dashSplit = cleaned.split(/\s*[—–]\s*/);
  if (dashSplit.length >= 2 && dashSplit[0].trim().length >= 3) {
    const primary = dashSplit[0].trim();
    const rest = dashSplit.slice(1).join(' · ').trim();
    const primaryComma = primary.split(/,\s*/);
    if (primaryComma.length >= 2 && primaryComma[0].trim().length >= 3) {
      return {
        name: primaryComma[0].trim().slice(0, 120),
        subtitle: [...primaryComma.slice(1), rest].filter(Boolean).join(', ').slice(0, 180) || null,
        rank,
      };
    }
    return {
      name: primary.slice(0, 120),
      subtitle: rest ? rest.slice(0, 180) : null,
      rank,
    };
  }

  const commaIndex = cleaned.indexOf(',');
  if (commaIndex > 2) {
    const left = cleaned.slice(0, commaIndex).trim();
    const right = cleaned.slice(commaIndex + 1).trim();
    return {
      name: left.slice(0, 120),
      subtitle: right ? right.slice(0, 180) : null,
      rank,
    };
  }

  return {
    name: cleaned.slice(0, 120) || 'Saint',
    subtitle: null,
    rank,
  };
}

function parsePatronageList(rawText: string): string[] {
  const cleaned = rawText
    .replace(/^patron(?:\s+saint)?\s+of\s*:?\s*/i, '')
    .replace(/^patronage\s*:?\s*/i, '')
    .replace(/\.$/, '')
    .trim();

  if (!cleaned) return [];

  return cleaned
    .split(/,|;|\band\b/i)
    .map((item) => item.trim().replace(/^and\s+/i, '').replace(/\.$/, ''))
    .filter((item) => item.length > 1 && item.length <= 80)
    .map((item) => item.charAt(0).toUpperCase() + item.slice(1));
}

function extractPortraitUrl(contentHtml: string, fullHtml: string, pageUrl: string): string | null {
  const imgTagRegex = /<img\b[^>]*>/gi;
  const candidateSrcs: string[] = [];

  for (const match of contentHtml.matchAll(imgTagRegex)) {
    const tag = match[0];
    const srcMatch =
      tag.match(/\b(?:data-lazy-src|data-src|src)\s*=\s*["']([^"']+)["']/i) ??
      tag.match(/\bsrc\s*=\s*([^\s>]+)/i);
    if (srcMatch?.[1]) {
      candidateSrcs.push(decodeHtmlEntities(srcMatch[1].trim()));
    }
  }

  const ogImage = extractMetaContent(fullHtml, 'property', 'og:image');
  if (ogImage) {
    candidateSrcs.push(ogImage);
  }

  for (const rawSrc of candidateSrcs) {
    if (!rawSrc || rawSrc.startsWith('data:') || IGNORED_IMAGE_HINTS.test(rawSrc)) {
      continue;
    }

    try {
      const resolved = new URL(rawSrc, pageUrl);
      if (resolved.protocol === 'https:') {
        return resolved.toString();
      }
    } catch {
      continue;
    }
  }

  return null;
}

function splitParagraphIntoBackgroundAndLife(paragraph: string): {
  background: string;
  life: string[];
} {
  const sentences = paragraph
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length >= 2) {
    const splitPoint = Math.max(1, Math.floor(sentences.length / 2));
    return {
      background: sentences.slice(0, splitPoint).join(' '),
      life: [sentences.slice(splitPoint).join(' ')],
    };
  }

  return {
    background: paragraph,
    life: [paragraph],
  };
}

function isBoilerplateLine(line: string): boolean {
  return BOILERPLATE_LINE_PATTERNS.some((pattern) => pattern.test(line));
}

/**
 * Parses a single `mycatholic.life` saint detail HTML page into structured fields
 * ready for SAINTLY validation and upsert.
 */
export function parseSaintPageHtml(
  html: string,
  meta: SaintPageParseMeta,
): ParsedMyCatholicSaint {
  const h1Match = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  const titleTagMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const ogTitle = extractMetaContent(html, 'property', 'og:title');
  const rawHeading =
    (h1Match?.[1] ? normalizeInlineText(h1Match[1]) : null) ||
    ogTitle ||
    meta.title ||
    (titleTagMatch?.[1] ? normalizeInlineText(titleTagMatch[1]) : null) ||
    'Saint';

  const parsedTitle = splitNameAndSubtitle(rawHeading);
  let rank = parsedTitle.rank;
  let subtitle = parsedTitle.subtitle;

  const detectedDate =
    (meta.month && meta.day && isValidMonthDay(meta.month, meta.day)
      ? { month: meta.month, day: meta.day }
      : null) ??
    extractMonthDayFromText(rawHeading) ??
    extractMonthDayFromUrl(meta.url) ??
    extractMonthDayFromText(stripHtmlTags(html).slice(0, 1200));

  const feastMonth = detectedDate?.month ?? 1;
  const feastDay = detectedDate?.day ?? 1;

  const contentHtml = extractMainContentHtml(html);

  // Extract optional blockquote before parsing paragraphs
  let messageQuote: string | null = null;
  let messageSource: string | null = null;
  const blockquoteMatch = contentHtml.match(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/i);
  if (blockquoteMatch?.[1]) {
    const citeMatch = blockquoteMatch[1].match(/<cite\b[^>]*>([\s\S]*?)<\/cite>/i);
    const quoteBodyHtml = citeMatch
      ? blockquoteMatch[1].replace(citeMatch[0], '')
      : blockquoteMatch[1];
    const quoteText = normalizeInlineText(quoteBodyHtml).replace(/^[“"']+|[”"']+$/g, '').trim();
    if (quoteText.length >= 10) {
      const dashAttribution = quoteText.match(/^(.*?)\s*[—–]\s*([^—–]{3,80})$/);
      if (citeMatch?.[1]) {
        messageQuote = quoteText;
        messageSource = normalizeInlineText(citeMatch[1]);
      } else if (dashAttribution) {
        messageQuote = dashAttribution[1].replace(/^[“"']+|[”"']+$/g, '').trim();
        messageSource = dashAttribution[2].trim();
      } else {
        messageQuote = quoteText;
      }
    }
  }

  // Remove blockquote from narrative stream to avoid duplicating it in biography paragraphs
  const contentWithoutQuotes = blockquoteMatch
    ? contentHtml.replace(blockquoteMatch[0], '')
    : contentHtml;

  // Walk block elements in document order (headings + paragraphs)
  const blockRegex = /<(h[2-6]|p)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  const narrativeParagraphs: string[] = [];
  const prayerParagraphs: string[] = [];
  let inPrayerSection = false;
  let lived: string | null = null;
  let honours: string | null = null;
  let patronOf: string[] = [];

  for (const match of contentWithoutQuotes.matchAll(blockRegex)) {
    const tag = match[1].toLowerCase();
    const text = normalizeInlineText(match[2] ?? '');
    if (!text || isBoilerplateLine(text)) {
      continue;
    }

    if (tag.startsWith('h')) {
      if (/\b(?:closing\s+)?prayer\b/i.test(text)) {
        inPrayerSection = true;
      } else if (inPrayerSection) {
        inPrayerSection = false;
      }
      continue;
    }

    // Metadata lines near top of article
    if (!inPrayerSection && narrativeParagraphs.length <= 2) {
      if (!rank) {
        const matchedRank = RANK_PATTERNS.find((r) => new RegExp(`^${r.pattern.source}$`, 'i').test(text));
        if (matchedRank) {
          rank = matchedRank.label;
          continue;
        }
      }

      if (/^feast\s+day\s*:/i.test(text) || /^liturgical\s+color\s*:/i.test(text)) {
        continue;
      }

      if (/^(?:patron(?:\s+saint)?\s+of|patronage)\s*:?/i.test(text)) {
        const parsed = parsePatronageList(text);
        if (parsed.length > 0) {
          patronOf = parsed;
          continue;
        }
      }

      if (/^(?:canonis|canoniz|beatif)/i.test(text) && text.length <= 180) {
        honours = text.replace(/\.$/, '');
        continue;
      }

      if (
        !lived &&
        text.length <= 80 &&
        /^(?:lived\s*:?\s*)?(?:c\.?\s*)?(?:\d{2,4}\s*[–—-]\s*(?:c\.?\s*)?\d{2,4}|first\s+century|second\s+century|third\s+century|fourth\s+century|died\s+c?\.?\s*\d{2,4})/i.test(
          text,
        )
      ) {
        lived = text.replace(/^lived\s*:?\s*/i, '').replace(/\.$/, '').trim();
        continue;
      }
    }

    if (/^(?:closing\s+)?prayer\s*:/i.test(text)) {
      inPrayerSection = true;
      const afterLabel = text.replace(/^(?:closing\s+)?prayer\s*:\s*/i, '').trim();
      if (afterLabel) {
        prayerParagraphs.push(afterLabel);
      }
      continue;
    }

    if (inPrayerSection) {
      if (/^(?:source|further\s+reading|see\s+also|related)\s*:/i.test(text)) {
        inPrayerSection = false;
        continue;
      }
      prayerParagraphs.push(text);
      continue;
    }

    if (!subtitle && narrativeParagraphs.length === 0 && text.length <= 120 && !/[.!?]$/.test(text)) {
      subtitle = text;
      continue;
    }

    narrativeParagraphs.push(text);
  }

  // If no explicit Prayer heading was found, inspect trailing paragraph for a closing prayer
  if (prayerParagraphs.length === 0 && narrativeParagraphs.length >= 2) {
    const lastParagraph = narrativeParagraphs[narrativeParagraphs.length - 1];
    if (/\bAmen\.?$/i.test(lastParagraph) && /(?:pray for us|lord|jesus|intercede|saint\s)/i.test(lastParagraph)) {
      prayerParagraphs.push(narrativeParagraphs.pop()!);
    }
  }

  // Extract inline lived years from opening paragraph if not found as standalone metadata line
  if (!lived && narrativeParagraphs[0]) {
    const inlineYears = narrativeParagraphs[0].match(/\(((?:c\.?\s*)?\d{3,4}\s*[–—-]\s*(?:c\.?\s*)?\d{3,4})\)/);
    if (inlineYears?.[1]) {
      lived = inlineYears[1].replace(/\s*[-—]\s*/, '–').trim();
    }
  }

  let background = '';
  let life: string[] = [];

  if (narrativeParagraphs.length >= 2) {
    background = narrativeParagraphs[0];
    life = narrativeParagraphs.slice(1);
  } else if (narrativeParagraphs.length === 1) {
    const split = splitParagraphIntoBackgroundAndLife(narrativeParagraphs[0]);
    background = split.background;
    life = split.life;
  }

  const metaDescription =
    extractMetaContent(html, 'property', 'og:description') ??
    extractMetaContent(html, 'name', 'description');

  const rawTeaser =
    metaDescription && metaDescription.length >= 20 && metaDescription.length <= 240
      ? metaDescription
      : getSaintTeaser(null, background, 180) || null;
  const teaser = rawTeaser ? rawTeaser.slice(0, 240) : null;

  const slug = resolveCanonicalSaintSlug(parsedTitle.name);
  const portraitUrl = extractPortraitUrl(contentHtml, html, meta.url);

  const closingPrayer: SeedSaintPrayer | null =
    prayerParagraphs.length > 0
      ? {
          slug: 'closing-prayer',
          title: `Prayer to ${parsedTitle.name}`,
          kind: 'Closing Prayer',
          note: 'Closing prayer from the liturgical biography.',
          text: prayerParagraphs,
        }
      : null;

  return {
    name: parsedTitle.name,
    slug,
    feastMonth,
    feastDay,
    rank,
    subtitle,
    lived,
    patronOf,
    honours,
    teaser,
    background,
    life,
    messageQuote,
    messageSource,
    closingPrayer,
    portraitUrl,
    sourceUrl: meta.url,
  };
}

const ImportHttpsUrlSchema = z
  .string()
  .trim()
  .url('URL must be valid.')
  .refine((value) => {
    try {
      return new URL(value).protocol === 'https:';
    } catch {
      return false;
    }
  }, 'URL must start with https://.');

const ImportClosingPrayerObjectSchema = z.object({
  slug: z.string().trim().regex(SLUG_PATTERN).optional(),
  title: z.string().trim().min(1).max(160).optional(),
  kind: z.string().trim().min(1).max(80).optional(),
  note: z.string().trim().max(300).nullable().optional(),
  text: z.union([
    z.string().trim().min(1).transform((line) => [line]),
    z.array(z.string().trim().min(1)).min(1),
  ]),
});

const ImportFileRecordSchema = z
  .object({
    name: z.string().trim().min(2, 'Saint name must be at least 2 characters.').max(120),
    slug: z.string().trim().regex(SLUG_PATTERN).max(120).optional(),
    feastMonth: z.number().int().min(1).max(12),
    feastDay: z.number().int().min(1).max(31),
    rank: z.string().trim().max(60).nullable().optional().default(null),
    subtitle: z.string().trim().max(180).nullable().optional().default(null),
    lived: z.string().trim().max(80).nullable().optional().default(null),
    patronOf: z
      .array(z.string().trim().min(1))
      .optional()
      .default([]),
    honours: z.string().trim().max(180).nullable().optional().default(null),
    teaser: z.string().trim().max(240).nullable().optional().default(null),
    background: z.string().trim().default(''),
    life: z
      .union([
        z.string().trim().transform((value) => (value ? [value] : [])),
        z.array(z.string().trim()).transform((items) => items.filter(Boolean)),
      ])
      .optional()
      .default([]),
    messageQuote: z.string().trim().nullable().optional().default(null),
    messageSource: z.string().trim().nullable().optional().default(null),
    closingPrayer: z
      .union([
        z.string().trim().min(1),
        z.array(z.string().trim().min(1)).min(1),
        ImportClosingPrayerObjectSchema,
      ])
      .nullable()
      .optional()
      .default(null),
    portraitUrl: ImportHttpsUrlSchema.nullable().optional().default(null),
    sourceUrl: ImportHttpsUrlSchema.optional().default(
      'https://mycatholic.life/saints/saints-of-the-liturgical-year/',
    ),
  })
  .superRefine((record, ctx) => {
    if (!isValidMonthDay(record.feastMonth, record.feastDay)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['feastDay'],
        message: `Invalid feast date ${record.feastMonth}/${record.feastDay} for "${record.name}".`,
      });
    }
  });

const ImportFilePayloadSchema = z.union([
  z.array(ImportFileRecordSchema),
  z.object({ saints: z.array(ImportFileRecordSchema) }).transform((obj) => obj.saints),
]);

/**
 * Validates and normalizes JSON records passed via `--from-file=<path.json>`.
 */
export function parseImportFileRecords(rawJson: unknown): ParsedMyCatholicSaint[] {
  const records = ImportFilePayloadSchema.parse(rawJson);

  return records.map((record) => {
    const slug = record.slug ?? resolveCanonicalSaintSlug(record.name);
    let closingPrayer: SeedSaintPrayer | null = null;

    if (typeof record.closingPrayer === 'string') {
      closingPrayer = {
        slug: 'closing-prayer',
        title: `Prayer to ${record.name}`,
        kind: 'Closing Prayer',
        note: 'Closing prayer from the liturgical biography.',
        text: [record.closingPrayer],
      };
    } else if (Array.isArray(record.closingPrayer)) {
      closingPrayer = {
        slug: 'closing-prayer',
        title: `Prayer to ${record.name}`,
        kind: 'Closing Prayer',
        note: 'Closing prayer from the liturgical biography.',
        text: record.closingPrayer,
      };
    } else if (record.closingPrayer) {
      closingPrayer = {
        slug: record.closingPrayer.slug ?? 'closing-prayer',
        title: record.closingPrayer.title ?? `Prayer to ${record.name}`,
        kind: record.closingPrayer.kind ?? 'Closing Prayer',
        note: record.closingPrayer.note ?? null,
        text: record.closingPrayer.text,
      };
    }

    return {
      name: record.name,
      slug,
      feastMonth: record.feastMonth,
      feastDay: record.feastDay,
      rank: record.rank,
      subtitle: record.subtitle,
      lived: record.lived,
      patronOf: record.patronOf,
      honours: record.honours,
      teaser: record.teaser ?? (record.background ? getSaintTeaser(null, record.background, 180) : null),
      background: record.background,
      life: record.life,
      messageQuote: record.messageQuote,
      messageSource: record.messageSource,
      closingPrayer,
      portraitUrl: record.portraitUrl,
      sourceUrl: record.sourceUrl,
    };
  });
}
