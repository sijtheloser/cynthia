import { detectAntiBotChallenge } from '@/lib/saints/mycatholic-parser';
import {
  TRUSTED_CATHOLIC_DOMAINS,
  extractVerbatimPageContent,
  isTrustedCatholicUrl,
} from '@/lib/saints/source-fetcher';

const USER_AGENT =
  'SaintlySourceVerifier/1.0 (+https://saintly.app; personal devotional fact verification)';

interface FetchCliOptions {
  url: string | null;
  allowAnyHttps: boolean;
  help: boolean;
}

function parseCliArgs(argv: readonly string[]): FetchCliOptions {
  const options: FetchCliOptions = {
    url: null,
    allowAnyHttps: false,
    help: false,
  };

  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--allow-any-https') {
      options.allowAnyHttps = true;
    } else if (arg.startsWith('--url=')) {
      const value = arg.slice('--url='.length).trim();
      if (!value) {
        throw new Error('--url requires an https:// URL.');
      }
      options.url = value;
    } else {
      throw new Error(`Unknown CLI argument: ${arg}. Pass --help for usage.`);
    }
  }

  return options;
}

function printUsage(): void {
  console.log(`SAINTLY — Polite Primary Catholic Source Verbatim Fetcher

Usage:
  npm run fetch:saint-source -- --url=<https://...> [--allow-any-https]

Options:
  --url=<https://...>  Target primary Catholic page URL to fetch verbatim text from
  --allow-any-https    Allow HTTPS domains outside the default vetted Catholic allowlist
  --help, -h           Show this help message

Default vetted domains:
  ${TRUSTED_CATHOLIC_DOMAINS.join(', ')}

Behavior:
  - Never bypasses HTTP 403/429/CAPTCHA/anti-bot gates (returns JSON { ok: false, blocked: true } with exit code 2).
  - Outputs structured JSON { ok, blocked, status, url, finalUrl, domain, title, paragraphs, blockquotes }.
`);
}

async function main(): Promise<void> {
  const options = parseCliArgs(process.argv.slice(2));
  if (options.help) {
    printUsage();
    return;
  }

  if (!options.url) {
    throw new Error('Missing --url=<https://...>. Pass --help for usage.');
  }

  const trustCheck = isTrustedCatholicUrl(options.url);
  if (!options.allowAnyHttps && !trustCheck.trusted) {
    console.log(
      JSON.stringify(
        {
          ok: false,
          blocked: false,
          status: 0,
          url: options.url,
          domain: trustCheck.hostname,
          reason: trustCheck.reason,
        },
        null,
        2,
      ),
    );
    process.exit(1);
  }

  if (options.allowAnyHttps && !options.url.startsWith('https://')) {
    throw new Error('Only https:// URLs are allowed.');
  }

  const response = await fetch(options.url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(20_000),
  });

  const html = await response.text();
  const finalUrl = response.url || options.url;
  const finalHost = (() => {
    try {
      return new URL(finalUrl).hostname.toLowerCase();
    } catch {
      return trustCheck.hostname;
    }
  })();

  const antiBot = detectAntiBotChallenge(response.status, html);
  if (antiBot.blocked) {
    console.log(
      JSON.stringify(
        {
          ok: false,
          blocked: true,
          status: response.status,
          url: options.url,
          finalUrl,
          domain: finalHost,
          reason: antiBot.reason ?? 'Anti-bot or CAPTCHA protection active.',
        },
        null,
        2,
      ),
    );
    process.exit(2);
  }

  if (!response.ok) {
    console.log(
      JSON.stringify(
        {
          ok: false,
          blocked: false,
          status: response.status,
          url: options.url,
          finalUrl,
          domain: finalHost,
          reason: `HTTP ${response.status} fetching source page.`,
        },
        null,
        2,
      ),
    );
    process.exit(1);
  }

  const extracted = extractVerbatimPageContent(html, finalUrl);

  console.log(
    JSON.stringify(
      {
        ok: true,
        blocked: false,
        status: response.status,
        url: options.url,
        finalUrl,
        domain: finalHost,
        title: extracted.title,
        paragraphs: extracted.paragraphs,
        blockquotes: extracted.blockquotes,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.log(
    JSON.stringify(
      {
        ok: false,
        blocked: false,
        status: 0,
        reason: err instanceof Error ? err.message : String(err),
      },
      null,
      2,
    ),
  );
  process.exit(1);
});
