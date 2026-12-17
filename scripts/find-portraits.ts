import fs from 'node:fs';
import path from 'node:path';
import { formatFeastLabel } from '@/lib/saints/format';
import {
  formatFeastDatePrefix,
  parsePortraitCreditsManifest,
  type PortraitCreditEntry,
  type PortraitCreditsManifest,
} from '@/lib/saints/local-portraits';
import { detectSupportedImageFormat } from '@/lib/saints/tint';
import {
  WIKIMEDIA_USER_AGENT,
  buildSaintSearchQueries,
  isAllowedWikimediaUrl,
  isRelevantSaintSummary,
  renderPortraitReviewHtml,
  scorePortraitCandidate,
  type PortraitCandidateSource,
  type PortraitReviewCandidateItem,
  type PortraitReviewSaintEntry,
  type SaintLookupTarget,
  type ScoredPortraitCandidate,
  type WikimediaImageInfo,
} from '@/lib/saints/wikimedia-portraits';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';

const DEFAULT_OUT_DIR = 'imports/portrait-candidates';
const DEFAULT_PORTRAITS_DIR = 'imports/portraits';
const DEFAULT_DELAY_MS = 500;
const DEFAULT_MAX_CANDIDATES = 3;

interface CliOptions {
  month: number | null;
  slugs: string[];
  limit: number | null;
  includeExisting: boolean;
  download: boolean;
  maxCandidates: number;
  outDir: string;
  portraitsDir: string;
  delayMs: number;
  dryRun: boolean;
  promote: Array<{ slug: string; rank: number }>;
  positions: Map<string, { posX: number; posY: number }>;
  help: boolean;
}

interface SaintDbRow {
  id: string;
  slug: string;
  name: string;
  subtitle: string | null;
  feast_month: number;
  feast_day: number;
  rank: string | null;
  lived: string | null;
  portrait_path: string | null;
  status: string;
}

interface StagedCandidateRecord {
  rank: number;
  fileTitle: string;
  source: PortraitCandidateSource;
  score: number;
  width: number;
  height: number;
  mime: string;
  licenseLabel: string;
  licenseTier: ScoredPortraitCandidate['license']['tier'];
  portraitCredit: string;
  portraitAlt: string;
  sourcePageUrl: string;
  downloadUrl: string;
  localFile: string | null;
}

interface StagedSaintRecord {
  slug: string;
  name: string;
  feastMonth: number;
  feastDay: number;
  feastLabel: string;
  subtitle: string | null;
  wikipediaUrl: string | null;
  wikidataId: string | null;
  commonsCategory: string | null;
  candidates: StagedCandidateRecord[];
}

interface StagedManifest {
  generatedAt: string;
  saints: StagedSaintRecord[];
}

class WikimediaBlockedError extends Error {
  constructor(
    public readonly status: number,
    public readonly url: string,
  ) {
    super(`Wikimedia API blocked request with HTTP ${status} at ${url}. Stopping without bypassing.`);
    this.name = 'WikimediaBlockedError';
  }
}

function loadEnvFile(filePath: string): void {
  if (!fs.existsSync(filePath)) return;
  const raw = fs.readFileSync(filePath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

function parsePromoteSpec(raw: string): Array<{ slug: string; rank: number }> {
  const result: Array<{ slug: string; rank: number }> = [];
  for (const token of raw.split(',')) {
    const trimmed = token.trim();
    if (!trimmed) continue;
    const match = /^([a-z0-9-]+):(\d+)$/i.exec(trimmed);
    if (!match) {
      throw new Error(`Invalid --promote item "${trimmed}". Expected <slug>:<rank>.`);
    }
    const rank = Number.parseInt(match[2], 10);
    if (rank < 1) {
      throw new Error(`Invalid candidate rank in "${trimmed}". Rank must be >= 1.`);
    }
    result.push({ slug: match[1].toLowerCase(), rank });
  }
  return result;
}

function parsePosSpec(raw: string): Map<string, { posX: number; posY: number }> {
  const map = new Map<string, { posX: number; posY: number }>();
  for (const token of raw.split(';')) {
    const trimmed = token.trim();
    if (!trimmed) continue;
    const match = /^([a-z0-9-]+):(\d{1,3}),(\d{1,3})$/i.exec(trimmed);
    if (!match) {
      throw new Error(`Invalid --pos item "${trimmed}". Expected <slug>:<x>,<y> (semicolon-separated for multiple).`);
    }
    const posX = Number.parseInt(match[2], 10);
    const posY = Number.parseInt(match[3], 10);
    if (posX < 0 || posX > 100 || posY < 0 || posY > 100) {
      throw new Error(`Invalid focal point percentages in "${trimmed}". Expected 0..100.`);
    }
    map.set(match[1].toLowerCase(), { posX, posY });
  }
  return map;
}

function parseCliArgs(argv: readonly string[]): CliOptions {
  const options: CliOptions = {
    month: null,
    slugs: [],
    limit: null,
    includeExisting: false,
    download: false,
    maxCandidates: DEFAULT_MAX_CANDIDATES,
    outDir: DEFAULT_OUT_DIR,
    portraitsDir: DEFAULT_PORTRAITS_DIR,
    delayMs: DEFAULT_DELAY_MS,
    dryRun: false,
    promote: [],
    positions: new Map(),
    help: false,
  };

  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--include-existing') {
      options.includeExisting = true;
    } else if (arg === '--download') {
      options.download = true;
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg.startsWith('--month=')) {
      const value = Number.parseInt(arg.slice('--month='.length), 10);
      if (!Number.isInteger(value) || value < 1 || value > 12) {
        throw new Error(`Invalid --month value "${arg}". Expected 1..12.`);
      }
      options.month = value;
    } else if (arg.startsWith('--slug=')) {
      options.slugs = arg
        .slice('--slug='.length)
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
    } else if (arg.startsWith('--limit=')) {
      const value = Number.parseInt(arg.slice('--limit='.length), 10);
      if (!Number.isInteger(value) || value < 1) {
        throw new Error(`Invalid --limit value "${arg}". Expected >= 1.`);
      }
      options.limit = value;
    } else if (arg.startsWith('--max-candidates=')) {
      const value = Number.parseInt(arg.slice('--max-candidates='.length), 10);
      if (!Number.isInteger(value) || value < 1 || value > 6) {
        throw new Error(`Invalid --max-candidates value "${arg}". Expected 1..6.`);
      }
      options.maxCandidates = value;
    } else if (arg.startsWith('--out-dir=')) {
      const value = arg.slice('--out-dir='.length).trim();
      if (!value) throw new Error('--out-dir requires a path.');
      options.outDir = value;
    } else if (arg.startsWith('--portraits-dir=')) {
      const value = arg.slice('--portraits-dir='.length).trim();
      if (!value) throw new Error('--portraits-dir requires a path.');
      options.portraitsDir = value;
    } else if (arg.startsWith('--delay-ms=')) {
      const value = Number.parseInt(arg.slice('--delay-ms='.length), 10);
      if (!Number.isInteger(value) || value < 0) {
        throw new Error(`Invalid --delay-ms value "${arg}". Expected >= 0.`);
      }
      options.delayMs = value;
    } else if (arg.startsWith('--promote=')) {
      options.promote = parsePromoteSpec(arg.slice('--promote='.length));
    } else if (arg.startsWith('--pos=')) {
      options.positions = parsePosSpec(arg.slice('--pos='.length));
    } else {
      throw new Error(`Unknown CLI argument: ${arg}. Pass --help for usage.`);
    }
  }

  return options;
}

function printUsage(): void {
  console.log(`SAINTLY — Wikimedia Commons / Wikidata Public-Domain Portrait Finder

Usage:
  npm run find:portraits -- [--month=12] [--slug=bibiana,adelaide] [--download] [--dry-run]
  npm run find:portraits -- --promote=bibiana:1,adelaide:1 [--pos="bibiana:50,22;adelaide:48,20"]

Options:
  --month=<1..12>          Filter saints by feast month
  --slug=<slug1,slug2>     Filter saints by exact slug(s)
  --limit=<N>              Max number of saints to query
  --include-existing       Include saints that already have a portrait_path
  --download               Download top candidates into imports/portrait-candidates/ + review.html
  --max-candidates=<1..6>  Max candidates to keep per saint (default: 3)
  --promote=<slug:rank,..> Promote reviewed candidates into imports/portraits/ + credits.json
  --pos=<slug:x,y;...>     Optional focal points (0..100) merged during --promote
  --out-dir=<dir>          Staging directory (default: imports/portrait-candidates)
  --portraits-dir=<dir>    Target portraits directory (default: imports/portraits)
  --delay-ms=<ms>          Polite delay between API requests (default: 500)
  --dry-run                Preview actions without writing files
  --help, -h               Show this help message
`);
}

async function pause(ms: number): Promise<void> {
  if (ms <= 0) return;
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWikimediaJson<T>(url: string, delayMs: number): Promise<T> {
  if (!isAllowedWikimediaUrl(url)) {
    throw new Error(`Blocked non-Wikimedia URL: ${url}`);
  }
  await pause(delayMs);

  const response = await fetch(url, {
    headers: {
      'User-Agent': WIKIMEDIA_USER_AGENT,
      Accept: 'application/json',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(20_000),
  });

  if (response.url && !isAllowedWikimediaUrl(response.url)) {
    throw new Error(`Wikimedia redirect escaped allowlist: ${response.url}`);
  }
  if (response.status === 403 || response.status === 429) {
    throw new WikimediaBlockedError(response.status, response.url || url);
  }
  if (!response.ok) {
    throw new Error(`Wikimedia API HTTP ${response.status} for ${url}`);
  }

  return (await response.json()) as T;
}

async function fetchWikimediaBinary(url: string, delayMs: number): Promise<Buffer> {
  if (!isAllowedWikimediaUrl(url)) {
    throw new Error(`Blocked non-Wikimedia download URL: ${url}`);
  }
  await pause(delayMs);

  const response = await fetch(url, {
    headers: {
      'User-Agent': WIKIMEDIA_USER_AGENT,
      Accept: 'image/jpeg,image/png,image/webp,image/*;q=0.8',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(20_000),
  });

  if (response.url && !isAllowedWikimediaUrl(response.url)) {
    throw new Error(`Wikimedia media redirect escaped allowlist: ${response.url}`);
  }
  if (response.status === 403 || response.status === 429) {
    throw new WikimediaBlockedError(response.status, response.url || url);
  }
  if (!response.ok) {
    throw new Error(`Wikimedia media HTTP ${response.status} for ${url}`);
  }

  return Buffer.from(await response.arrayBuffer());
}

interface WikiSearchResponse {
  query?: {
    search?: Array<{ title: string }>;
  };
}

interface WikiPageDetailsResponse {
  query?: {
    pages?: Record<
      string,
      {
        title?: string;
        fullurl?: string;
        extract?: string;
        pageimage?: string;
        pageprops?: {
          wikibase_item?: string;
        };
      }
    >;
  };
}

interface WikidataEntitiesResponse {
  entities?: Record<
    string,
    {
      claims?: Record<
        string,
        Array<{
          mainsnak?: {
            datavalue?: {
              value?: string;
            };
          };
        }>
      >;
    }
  >;
}

interface CommonsCategoryResponse {
  query?: {
    categorymembers?: Array<{ title?: string }>;
  };
}

interface CommonsSearchResponse {
  query?: {
    search?: Array<{ title?: string }>;
  };
}

interface CommonsImageInfoResponse {
  query?: {
    pages?: Record<
      string,
      {
        title?: string;
        missing?: string;
        imageinfo?: WikimediaImageInfo[];
      }
    >;
  };
}

const SOURCE_PRIORITY: Readonly<Record<PortraitCandidateSource, number>> = {
  'wikidata-p18': 4,
  'wikipedia-pageimage': 3,
  'commons-category': 2,
  'commons-search': 1,
};

function addCandidateTitle(
  map: Map<string, PortraitCandidateSource>,
  rawTitle: string | null | undefined,
  source: PortraitCandidateSource,
): void {
  const cleaned = rawTitle?.trim();
  if (!cleaned) return;
  const normalized = cleaned.startsWith('File:') ? cleaned : `File:${cleaned}`;
  const existing = map.get(normalized);
  if (!existing || SOURCE_PRIORITY[source] > SOURCE_PRIORITY[existing]) {
    map.set(normalized, source);
  }
}

async function resolveWikipediaAndWikidata(
  saint: SaintLookupTarget,
  delayMs: number,
): Promise<{
  wikipediaUrl: string | null;
  wikidataId: string | null;
  wikipediaPageImage: string | null;
  wikidataImage: string | null;
  commonsCategory: string | null;
}> {
  const queries = buildSaintSearchQueries(saint);
  const candidateTitles: string[] = [];

  for (const query of queries.slice(0, 2)) {
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=4&format=json`;
    const searchData = await fetchWikimediaJson<WikiSearchResponse>(searchUrl, delayMs);
    for (const item of searchData.query?.search ?? []) {
      if (item.title && !candidateTitles.includes(item.title)) {
        candidateTitles.push(item.title);
      }
    }
    if (candidateTitles.length >= 5) break;
  }

  let matchedPage: {
    title: string;
    fullurl: string | null;
    wikidataId: string | null;
    pageimage: string | null;
  } | null = null;

  if (candidateTitles.length > 0) {
    const detailsUrl = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(candidateTitles.slice(0, 6).join('|'))}&prop=extracts|pageimages|pageprops|info&inprop=url&exintro=1&explaintext=1&exchars=700&piprop=name&ppprop=wikibase_item&redirects=1&format=json`;
    const detailsData = await fetchWikimediaJson<WikiPageDetailsResponse>(detailsUrl, delayMs);
    const pagesByTitle = new Map<
      string,
      NonNullable<NonNullable<WikiPageDetailsResponse['query']>['pages']>[string]
    >();
    for (const page of Object.values(detailsData.query?.pages ?? {})) {
      if (page.title) {
        pagesByTitle.set(page.title.toLowerCase(), page);
      }
    }

    const orderedPages = [
      ...candidateTitles
        .map((title) => pagesByTitle.get(title.toLowerCase()))
        .filter((page): page is NonNullable<typeof page> => Boolean(page)),
      ...Object.values(detailsData.query?.pages ?? {}),
    ];

    for (const page of orderedPages) {
      if (!page.title) continue;
      if (isRelevantSaintSummary(saint, page.title, page.extract ?? '')) {
        matchedPage = {
          title: page.title,
          fullurl: page.fullurl ?? null,
          wikidataId: page.pageprops?.wikibase_item ?? null,
          pageimage: page.pageimage ?? null,
        };
        break;
      }
    }
  }

  let wikidataImage: string | null = null;
  let commonsCategory: string | null = null;

  if (matchedPage?.wikidataId) {
    const wdUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(matchedPage.wikidataId)}&props=claims&format=json`;
    const wdData = await fetchWikimediaJson<WikidataEntitiesResponse>(wdUrl, delayMs);
    const claims = wdData.entities?.[matchedPage.wikidataId]?.claims;
    wikidataImage = claims?.P18?.[0]?.mainsnak?.datavalue?.value ?? null;
    commonsCategory = claims?.P373?.[0]?.mainsnak?.datavalue?.value ?? null;
  }

  return {
    wikipediaUrl: matchedPage?.fullurl ?? null,
    wikidataId: matchedPage?.wikidataId ?? null,
    wikipediaPageImage: matchedPage?.pageimage ?? null,
    wikidataImage,
    commonsCategory,
  };
}

async function discoverCandidatesForSaint(
  saint: SaintLookupTarget,
  delayMs: number,
  maxCandidates: number,
): Promise<{
  wikipediaUrl: string | null;
  wikidataId: string | null;
  commonsCategory: string | null;
  candidates: ScoredPortraitCandidate[];
}> {
  const wiki = await resolveWikipediaAndWikidata(saint, delayMs);
  const candidateSources = new Map<string, PortraitCandidateSource>();

  addCandidateTitle(candidateSources, wiki.wikidataImage, 'wikidata-p18');
  addCandidateTitle(candidateSources, wiki.wikipediaPageImage, 'wikipedia-pageimage');

  if (wiki.commonsCategory) {
    const catTitle = wiki.commonsCategory.startsWith('Category:')
      ? wiki.commonsCategory
      : `Category:${wiki.commonsCategory}`;
    const catUrl = `https://commons.wikimedia.org/w/api.php?action=query&list=categorymembers&cmtitle=${encodeURIComponent(catTitle)}&cmtype=file&cmnamespace=6&cmlimit=15&format=json`;
    const catData = await fetchWikimediaJson<CommonsCategoryResponse>(catUrl, delayMs);
    for (const member of catData.query?.categorymembers ?? []) {
      addCandidateTitle(candidateSources, member.title, 'commons-category');
    }
  }

  const queries = buildSaintSearchQueries(saint);
  for (const query of queries.slice(0, 2)) {
    const commonsSearchUrl = `https://commons.wikimedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srnamespace=6&srlimit=10&format=json`;
    const commonsSearchData = await fetchWikimediaJson<CommonsSearchResponse>(
      commonsSearchUrl,
      delayMs,
    );
    for (const hit of commonsSearchData.query?.search ?? []) {
      addCandidateTitle(candidateSources, hit.title, 'commons-search');
    }
    if (candidateSources.size >= 16) break;
  }

  const titles = Array.from(candidateSources.keys());
  const scored: ScoredPortraitCandidate[] = [];

  for (let i = 0; i < titles.length; i += 20) {
    const chunk = titles.slice(i, i + 20);
    const infoUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(chunk.join('|'))}&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1280&iiextmetadatafilter=LicenseShortName|License|UsageTerms|Restrictions|NonFree|Artist|ObjectName|ImageDescription&format=json`;
    const infoData = await fetchWikimediaJson<CommonsImageInfoResponse>(infoUrl, delayMs);

    for (const page of Object.values(infoData.query?.pages ?? {})) {
      if (!page.title || page.missing !== undefined) continue;
      const imageInfo = page.imageinfo?.[0];
      const source = candidateSources.get(page.title) ?? 'commons-search';
      if (!imageInfo) continue;

      const candidate = scorePortraitCandidate({
        saint,
        fileTitle: page.title,
        source,
        imageInfo,
      });
      if (candidate) {
        scored.push(candidate);
      }
    }
  }

  scored.sort((a, b) => b.score - a.score || b.width * b.height - a.width * a.height);

  return {
    wikipediaUrl: wiki.wikipediaUrl,
    wikidataId: wiki.wikidataId,
    commonsCategory: wiki.commonsCategory,
    candidates: scored.slice(0, maxCandidates),
  };
}

function extensionForImageFormat(format: ReturnType<typeof detectSupportedImageFormat>): string {
  switch (format) {
    case 'jpeg':
      return '.jpg';
    case 'png':
      return '.png';
    case 'webp':
      return '.webp';
    case 'heic':
      return '.heic';
    default:
      return '.jpg';
  }
}

function readExistingCreditsManifest(creditsPath: string): PortraitCreditsManifest {
  if (!fs.existsSync(creditsPath)) {
    return {};
  }
  const raw: unknown = JSON.parse(fs.readFileSync(creditsPath, 'utf8'));
  return parsePortraitCreditsManifest(raw);
}

function runPromoteMode(options: CliOptions, outDir: string, portraitsDir: string): void {
  const manifestPath = path.join(outDir, 'candidates.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Candidate manifest not found at ${manifestPath}. Run with --download first.`);
  }

  const staged = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as StagedManifest;
  const saintsBySlug = new Map(staged.saints.map((saint) => [saint.slug.toLowerCase(), saint]));
  const creditsPath = path.join(portraitsDir, 'credits.json');
  const creditsManifest = readExistingCreditsManifest(creditsPath);

  let promotedCount = 0;

  for (const pick of options.promote) {
    const saint = saintsBySlug.get(pick.slug);
    if (!saint) {
      throw new Error(`Saint "${pick.slug}" not found in ${manifestPath}.`);
    }
    const candidate = saint.candidates.find((item) => item.rank === pick.rank);
    if (!candidate) {
      throw new Error(
        `Candidate rank #${pick.rank} not found for "${pick.slug}" in ${manifestPath}.`,
      );
    }
    if (!candidate.localFile) {
      throw new Error(
        `Candidate #${pick.rank} for "${pick.slug}" has no local downloaded file. Re-run with --download first.`,
      );
    }

    const sourceFilePath = path.join(outDir, candidate.localFile);
    if (!fs.existsSync(sourceFilePath)) {
      throw new Error(`Downloaded candidate file missing: ${sourceFilePath}`);
    }

    const ext = path.extname(sourceFilePath).toLowerCase() || '.jpg';
    const datePrefix = formatFeastDatePrefix(saint.feastMonth, saint.feastDay);
    const targetFilename = `${datePrefix}-${saint.slug}${ext}`;
    const targetFilePath = path.join(portraitsDir, targetFilename);
    const pos = options.positions.get(saint.slug);

    const creditEntry: PortraitCreditEntry = {
      portraitCredit: candidate.portraitCredit,
      portraitAlt: candidate.portraitAlt,
      sourcePageUrl: candidate.sourcePageUrl,
      license: candidate.licenseLabel,
      ...(pos ? { portraitPosX: pos.posX, portraitPosY: pos.posY } : {}),
    };

    if (options.dryRun) {
      console.log(
        `[dry-run] Would promote ${candidate.localFile} -> ${path.relative(process.cwd(), targetFilePath)} (${candidate.licenseLabel})`,
      );
      promotedCount += 1;
      continue;
    }

    fs.mkdirSync(portraitsDir, { recursive: true });
    fs.copyFileSync(sourceFilePath, targetFilePath);
    creditsManifest[targetFilename] = creditEntry;
    promotedCount += 1;
    console.log(
      `[promoted] ${targetFilename} <- ${candidate.fileTitle} (${candidate.licenseLabel})`,
    );
  }

  if (!options.dryRun && promotedCount > 0) {
    fs.writeFileSync(creditsPath, `${JSON.stringify(creditsManifest, null, 2)}\n`, 'utf8');
    console.log(
      `Updated ${path.relative(process.cwd(), creditsPath)} with ${promotedCount} promoted portrait(s).`,
    );
    console.log('Next: run `npm run sync:portraits -- --no-calendar` to upload and attach.');
  }
}

async function main(): Promise<void> {
  const options = parseCliArgs(process.argv.slice(2));
  if (options.help) {
    printUsage();
    return;
  }

  const root = process.cwd();
  loadEnvFile(path.join(root, '.env.local'));
  loadEnvFile(path.join(root, '.env'));

  const outDir = path.resolve(root, options.outDir);
  const portraitsDir = path.resolve(root, options.portraitsDir);

  if (options.promote.length > 0) {
    runPromoteMode(options, outDir, portraitsDir);
    return;
  }

  const admin = createAdminSupabaseClient();
  let query = admin
    .from('saints')
    .select('id, slug, name, subtitle, feast_month, feast_day, rank, lived, portrait_path, status')
    .order('feast_month', { ascending: true })
    .order('feast_day', { ascending: true })
    .order('slug', { ascending: true });

  if (options.month !== null) {
    query = query.eq('feast_month', options.month);
  }
  if (options.slugs.length > 0) {
    query = query.in('slug', options.slugs);
  }
  if (!options.includeExisting) {
    query = query.is('portrait_path', null);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(`Failed loading saints from Supabase: ${error.message}`);
  }

  let targets = (data ?? []) as SaintDbRow[];
  if (options.limit !== null) {
    targets = targets.slice(0, options.limit);
  }

  if (targets.length === 0) {
    console.log('No matching saints found for portrait lookup.');
    return;
  }

  console.log(`Searching Wikimedia Commons / Wikidata for ${targets.length} saint(s)...`);

  const stagedSaints: StagedSaintRecord[] = [];
  const reviewEntries: PortraitReviewSaintEntry[] = [];
  const filesDir = path.join(outDir, 'files');

  if (options.download && !options.dryRun) {
    fs.mkdirSync(filesDir, { recursive: true });
  }

  for (const row of targets) {
    const target: SaintLookupTarget = {
      slug: row.slug,
      name: row.name,
      subtitle: row.subtitle,
      rank: row.rank,
      lived: row.lived,
      feastMonth: row.feast_month,
      feastDay: row.feast_day,
    };

    const datePrefix = formatFeastDatePrefix(row.feast_month, row.feast_day);
    const feastLabel = formatFeastLabel(row.feast_month, row.feast_day);
    const discovery = await discoverCandidatesForSaint(
      target,
      options.delayMs,
      options.maxCandidates,
    );

    console.log(
      `[${datePrefix}] ${row.name} (${row.slug}) — ${discovery.candidates.length} candidate(s)` +
        (discovery.wikidataId ? ` [${discovery.wikidataId}]` : ''),
    );

    const stagedCandidates: StagedCandidateRecord[] = [];
    const reviewCandidates: PortraitReviewCandidateItem[] = [];

    for (let idx = 0; idx < discovery.candidates.length; idx += 1) {
      const candidate = discovery.candidates[idx];
      const rank = idx + 1;
      let localFile: string | null = null;

      if (options.download && !options.dryRun) {
        try {
          const binary = await fetchWikimediaBinary(candidate.downloadUrl, options.delayMs);
          const format = detectSupportedImageFormat(new Uint8Array(binary));
          if (!format) {
            console.warn(
              `  #${rank} skipped (${candidate.fileTitle}): unsupported image magic bytes.`,
            );
            continue;
          }
          const ext = extensionForImageFormat(format);
          const filename = `${row.slug}-${rank}${ext}`;
          fs.writeFileSync(path.join(filesDir, filename), binary);
          localFile = `files/${filename}`;
        } catch (err) {
          if (err instanceof WikimediaBlockedError) {
            throw err;
          }
          console.warn(
            `  #${rank} download failed (${candidate.fileTitle}): ${err instanceof Error ? err.message : String(err)}`,
          );
          continue;
        }
      }

      const finalRank = stagedCandidates.length + 1;
      console.log(
        `  #${finalRank} [score=${candidate.score}] ${candidate.license.label} | ${candidate.width}x${candidate.height} | ${candidate.fileTitle}`,
      );
      console.log(`      credit: ${candidate.portraitCredit}`);

      stagedCandidates.push({
        rank: finalRank,
        fileTitle: candidate.fileTitle,
        source: candidate.source,
        score: candidate.score,
        width: candidate.width,
        height: candidate.height,
        mime: candidate.mime,
        licenseLabel: candidate.license.label,
        licenseTier: candidate.license.tier,
        portraitCredit: candidate.portraitCredit,
        portraitAlt: candidate.portraitAlt,
        sourcePageUrl: candidate.sourcePageUrl,
        downloadUrl: candidate.downloadUrl,
        localFile,
      });

      reviewCandidates.push({
        rank: finalRank,
        fileTitle: candidate.fileTitle,
        source: candidate.source,
        score: candidate.score,
        width: candidate.width,
        height: candidate.height,
        licenseLabel: candidate.license.label,
        licenseTier: candidate.license.tier,
        portraitCredit: candidate.portraitCredit,
        sourcePageUrl: candidate.sourcePageUrl,
        localPreviewPath: localFile ?? candidate.downloadUrl,
      });
    }

    stagedSaints.push({
      slug: row.slug,
      name: row.name,
      feastMonth: row.feast_month,
      feastDay: row.feast_day,
      feastLabel,
      subtitle: row.subtitle,
      wikipediaUrl: discovery.wikipediaUrl,
      wikidataId: discovery.wikidataId,
      commonsCategory: discovery.commonsCategory,
      candidates: stagedCandidates,
    });

    reviewEntries.push({
      slug: row.slug,
      name: row.name,
      feastLabel,
      subtitle: row.subtitle,
      wikipediaUrl: discovery.wikipediaUrl,
      wikidataId: discovery.wikidataId,
      commonsCategory: discovery.commonsCategory,
      candidates: reviewCandidates,
    });
  }

  if (options.download && !options.dryRun) {
    fs.mkdirSync(outDir, { recursive: true });
    const manifest: StagedManifest = {
      generatedAt: new Date().toISOString(),
      saints: stagedSaints,
    };
    fs.writeFileSync(
      path.join(outDir, 'candidates.json'),
      `${JSON.stringify(manifest, null, 2)}\n`,
      'utf8',
    );
    fs.writeFileSync(
      path.join(outDir, 'review.html'),
      renderPortraitReviewHtml(reviewEntries),
      'utf8',
    );
    console.log(
      `\nWrote candidate manifest and visual review sheet to ${path.relative(process.cwd(), outDir)}/review.html`,
    );
  }
}

main().catch((err) => {
  console.error('find-portraits failed:', err instanceof Error ? err.message : err);
  process.exit(err instanceof WikimediaBlockedError ? 2 : 1);
});
