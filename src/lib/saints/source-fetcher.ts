import { decodeHtmlEntities, stripHtmlTags } from '@/lib/saints/mycatholic-parser';

/**
 * Vetted primary Catholic domains allowed by default for verbatim saint sourcing.
 */
export const TRUSTED_CATHOLIC_DOMAINS = [
  'vaticannews.va',
  'vatican.va',
  'franciscanmedia.org',
  'catholicculture.org',
  'ewtn.com',
  'usccb.org',
  'newadvent.org',
  'catholicsaints.info',
  'mycatholic.life',
  'catholic.org',
] as const;

export interface TrustedUrlCheck {
  trusted: boolean;
  hostname: string | null;
  reason: string | null;
}

export interface VerbatimSourceExtraction {
  url: string;
  title: string | null;
  paragraphs: string[];
  blockquotes: string[];
}

const CHROME_LINE_PATTERNS: readonly RegExp[] = [
  /^cookie/i,
  /^we use cookies/i,
  /^accept all/i,
  /^privacy policy/i,
  /^terms of (use|service)/i,
  /^subscribe to/i,
  /^sign up for/i,
  /^share this/i,
  /^follow us/i,
  /^copyright\s*©?/i,
  /^all rights reserved/i,
  /^skip to (main )?content/i,
  /^back to top/i,
  /^donate now/i,
  /^support our/i,
  /^advertisement$/i,
];

/**
 * Validates that a URL uses HTTPS and belongs to one of `TRUSTED_CATHOLIC_DOMAINS`
 * (exact host or subdomain).
 */
export function isTrustedCatholicUrl(rawUrl: string): TrustedUrlCheck {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { trusted: false, hostname: null, reason: 'URL is empty.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { trusted: false, hostname: null, reason: 'URL is not valid.' };
  }

  if (parsed.protocol !== 'https:') {
    return {
      trusted: false,
      hostname: parsed.hostname.toLowerCase(),
      reason: 'Only https:// URLs are permitted.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  const matched = TRUSTED_CATHOLIC_DOMAINS.some(
    (domain) => host === domain || host.endsWith(`.${domain}`),
  );

  if (!matched) {
    return {
      trusted: false,
      hostname: host,
      reason: `Domain "${host}" is not in the vetted primary Catholic domain list.`,
    };
  }

  return { trusted: true, hostname: host, reason: null };
}

function cleanBlockText(rawHtml: string): string {
  return decodeHtmlEntities(stripHtmlTags(rawHtml))
    .replace(/\s+/g, ' ')
    .trim();
}

function isBoilerplateChrome(text: string): boolean {
  if (text.length < 3) return true;
  return CHROME_LINE_PATTERNS.some((pattern) => pattern.test(text));
}

function isolatePrimaryContentRegion(html: string): string {
  const withoutNoise = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|nav|header|footer|aside|form)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');

  const articleMatches = Array.from(
    withoutNoise.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/gi),
  );
  if (articleMatches.length > 0) {
    const largestArticle = articleMatches.reduce((best, current) =>
      current[1].length > best[1].length ? current : best,
    );
    if (largestArticle[1].length >= 200) {
      return largestArticle[1];
    }
  }

  const mainMatch = /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(withoutNoise);
  if (mainMatch && mainMatch[1].length >= 200) {
    return mainMatch[1];
  }

  const bodyMatch = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(withoutNoise);
  return bodyMatch ? bodyMatch[1] : withoutNoise;
}

/**
 * Extracts verbatim title, blockquotes, and paragraph text from an HTML page without
 * paraphrasing or altering wording, stripping scripts and site chrome.
 */
export function extractVerbatimPageContent(
  html: string,
  url: string,
): VerbatimSourceExtraction {
  const h1Match = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = cleanBlockText(h1Match?.[1] ?? titleMatch?.[1] ?? '') || null;

  const region = isolatePrimaryContentRegion(html);

  const blockquotes: string[] = [];
  const seenQuotes = new Set<string>();
  for (const match of region.matchAll(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi)) {
    const text = cleanBlockText(match[1]);
    if (text && !isBoilerplateChrome(text) && !seenQuotes.has(text)) {
      seenQuotes.add(text);
      blockquotes.push(text);
    }
  }

  const paragraphs: string[] = [];
  const seenParagraphs = new Set<string>();
  for (const match of region.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const text = cleanBlockText(match[1]);
    if (text && !isBoilerplateChrome(text) && !seenParagraphs.has(text)) {
      seenParagraphs.add(text);
      paragraphs.push(text);
    }
  }

  return {
    url,
    title,
    paragraphs,
    blockquotes,
  };
}
