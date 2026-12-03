import '@testing-library/jest-dom/vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NovenaTracker } from '@/components/reader/NovenaTracker';
import { TabBar } from '@/components/reader/TabBar';
import { getRelativeLuminance } from '@/lib/saints/tint';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: vi.fn(),
  }),
  usePathname: () => '/',
}));

vi.mock('@/lib/saints/user-actions', () => ({
  toggleNovenaDayAction: vi.fn(),
  saveNovenaIntentionAction: vi.fn(),
  resetNovenaDaysAction: vi.fn(),
  removeNovenaAction: vi.fn(),
  updateNovenaReaderStepAction: vi.fn(),
}));

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

interface RgbaColor extends RgbColor {
  a: number;
}

type TokenMap = Record<string, string>;

const REPO_ROOT = process.cwd();
const GLOBALS_CSS_PATH = path.join(REPO_ROOT, 'src', 'app', 'globals.css');
const GLOBALS_CSS = fs.readFileSync(GLOBALS_CSS_PATH, 'utf8');

function extractBraceBlock(source: string, headerPattern: RegExp): string {
  const match = headerPattern.exec(source);
  if (!match) {
    throw new Error(`Could not locate CSS block matching ${headerPattern}`);
  }

  const openIndex = source.indexOf('{', match.index + match[0].length - 1);
  if (openIndex === -1) {
    throw new Error(`Missing opening brace for ${headerPattern}`);
  }

  let depth = 0;
  for (let i = openIndex; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return source.slice(openIndex + 1, i);
      }
    }
  }

  throw new Error(`Unclosed CSS block for ${headerPattern}`);
}

function parseCustomProperties(block: string): TokenMap {
  const tokens: TokenMap = {};
  const propPattern = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  let match: RegExpExecArray | null = propPattern.exec(block);
  while (match !== null) {
    tokens[match[1]] = match[2].trim();
    match = propPattern.exec(block);
  }
  return tokens;
}

function parseHexToRgb(hex: string): RgbColor {
  const cleaned = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-f]{6}$/i.test(cleaned)) {
    throw new Error(`Invalid 6-digit hex color: ${hex}`);
  }
  return {
    r: Number.parseInt(cleaned.slice(0, 2), 16),
    g: Number.parseInt(cleaned.slice(2, 4), 16),
    b: Number.parseInt(cleaned.slice(4, 6), 16),
  };
}

function parseRgba(value: string): RgbaColor {
  const match = /^rgba\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*\)$/i.exec(
    value.trim(),
  );
  if (!match) {
    throw new Error(`Invalid rgba() color: ${value}`);
  }
  return {
    r: Number(match[1]),
    g: Number(match[2]),
    b: Number(match[3]),
    a: Number(match[4]),
  };
}

function compositeOverSolid(rgbaValue: string, backgroundHex: string): RgbColor {
  const fg = parseRgba(rgbaValue);
  const bg = parseHexToRgb(backgroundHex);
  const alpha = Math.max(0, Math.min(1, fg.a));
  return {
    r: fg.r * alpha + bg.r * (1 - alpha),
    g: fg.g * alpha + bg.g * (1 - alpha),
    b: fg.b * alpha + bg.b * (1 - alpha),
  };
}

function contrastRatioFromRgb(c1: RgbColor, c2: RgbColor): number {
  const l1 = getRelativeLuminance(c1.r, c1.g, c1.b);
  const l2 = getRelativeLuminance(c2.r, c2.g, c2.b);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function contrastRatioHex(fgHex: string, bgHex: string): number {
  return contrastRatioFromRgb(parseHexToRgb(fgHex), parseHexToRgb(bgHex));
}

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(fullPath));
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

const lightBlock = extractBraceBlock(GLOBALS_CSS, /:root\s*\{/);
const mediaDarkOuterBlock = extractBraceBlock(
  GLOBALS_CSS,
  /@media\s*\(\s*prefers-color-scheme\s*:\s*dark\s*\)\s*\{/,
);
const mediaDarkInnerBlock = extractBraceBlock(
  mediaDarkOuterBlock,
  /:root:not\(\[data-theme='light'\]\)\s*\{/,
);
const explicitDarkBlock = extractBraceBlock(GLOBALS_CSS, /:root\[data-theme='dark'\]\s*\{/);

const LIGHT_TOKENS = parseCustomProperties(lightBlock);
const MEDIA_DARK_TOKENS = parseCustomProperties(mediaDarkInnerBlock);
const EXPLICIT_DARK_TOKENS = parseCustomProperties(explicitDarkBlock);

const COLOR_TOKEN_NAMES = [
  '--royal',
  '--royal-ink',
  '--action',
  '--action-ink',
  '--action-outline',
  '--gold',
  '--gold-ink',
  '--gold-ui',
  '--gold-soft',
  '--soft-blue',
  '--bg',
  '--bg-outer',
  '--surface',
  '--surface-2',
  '--ink',
  '--ink-soft',
  '--muted',
  '--ok',
  '--line',
] as const;

describe('WCAG 2.1 AA contrast tokens in src/app/globals.css', () => {
  it('defines identical color tokens across @media (prefers-color-scheme: dark) and :root[data-theme="dark"]', () => {
    expect(Object.keys(MEDIA_DARK_TOKENS).sort()).toEqual(Object.keys(EXPLICIT_DARK_TOKENS).sort());

    for (const token of COLOR_TOKEN_NAMES) {
      expect(LIGHT_TOKENS[token], `Light token ${token} should be defined`).toBeDefined();
      expect(MEDIA_DARK_TOKENS[token], `Media dark token ${token} should be defined`).toBeDefined();
      expect(
        EXPLICIT_DARK_TOKENS[token],
        `Explicit dark token ${token} should match @media dark`,
      ).toBe(MEDIA_DARK_TOKENS[token]);
    }
  });

  it('meets WCAG AA normal text contrast (>= 4.5:1) across Light Mode and Midnight Navy Dark Mode', () => {
    const themes: ReadonlyArray<{ label: string; tokens: TokenMap }> = [
      { label: 'Light Mode', tokens: LIGHT_TOKENS },
      { label: 'Midnight Navy Dark Mode', tokens: EXPLICIT_DARK_TOKENS },
    ];

    for (const { label, tokens } of themes) {
      const surfaces = ['--bg', '--surface', '--surface-2'] as const;

      for (const fg of ['--ink', '--ink-soft', '--muted', '--ok'] as const) {
        for (const bg of surfaces) {
          const ratio = contrastRatioHex(tokens[fg], tokens[bg]);
          expect(ratio, `${label}: ${fg} (${tokens[fg]}) on ${bg} (${tokens[bg]})`).toBeGreaterThanOrEqual(4.5);
        }
      }

      expect(
        contrastRatioHex(tokens['--action-ink'], tokens['--action']),
        `${label}: --action-ink on --action`,
      ).toBeGreaterThanOrEqual(4.5);

      for (const bg of ['--bg', '--surface'] as const) {
        expect(
          contrastRatioHex(tokens['--action-outline'], tokens[bg]),
          `${label}: --action-outline on ${bg}`,
        ).toBeGreaterThanOrEqual(4.5);

        expect(
          contrastRatioHex(tokens['--gold-ink'], tokens[bg]),
          `${label}: --gold-ink on ${bg}`,
        ).toBeGreaterThanOrEqual(4.5);

        const goldSoftComposite = compositeOverSolid(tokens['--gold-soft'], tokens[bg]);
        const goldOnGoldSoft = contrastRatioFromRgb(parseHexToRgb(tokens['--gold-ink']), goldSoftComposite);
        expect(
          goldOnGoldSoft,
          `${label}: --gold-ink on composited --gold-soft over ${bg}`,
        ).toBeGreaterThanOrEqual(4.5);
      }

      for (const royalForeground of [
        { name: '--royal-ink', hex: tokens['--royal-ink'] },
        { name: '--gold', hex: tokens['--gold'] },
        { name: '#e5bc62', hex: '#e5bc62' },
        { name: '#e8eef7', hex: '#e8eef7' },
      ]) {
        expect(
          contrastRatioHex(royalForeground.hex, tokens['--royal']),
          `${label}: ${royalForeground.name} (${royalForeground.hex}) on --royal (${tokens['--royal']})`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }

    // Explicitly verify Light --muted (#4e637e) on --surface-2 (#eaf0f8) exceeds 5.3:1
    expect(contrastRatioHex(LIGHT_TOKENS['--muted'], LIGHT_TOKENS['--surface-2'])).toBeGreaterThanOrEqual(5.3);
  });

  it('meets WCAG 2.1 SC 1.4.11 non-text UI contrast (>= 3.0:1) for --gold-ui and :focus-visible outlines', () => {
    const themes: ReadonlyArray<{ label: string; tokens: TokenMap; expectedGoldUi: string }> = [
      { label: 'Light Mode', tokens: LIGHT_TOKENS, expectedGoldUi: '#9e7118' },
      { label: 'Midnight Navy Dark Mode', tokens: EXPLICIT_DARK_TOKENS, expectedGoldUi: '#d6a644' },
    ];

    for (const { label, tokens, expectedGoldUi } of themes) {
      expect(tokens['--gold-ui'].toLowerCase()).toBe(expectedGoldUi);
      for (const bg of ['--bg', '--surface', '--surface-2'] as const) {
        const ratio = contrastRatioHex(tokens['--gold-ui'], tokens[bg]);
        expect(ratio, `${label}: --gold-ui on ${bg}`).toBeGreaterThanOrEqual(3.0);
      }
    }

    const focusVisibleBlock = extractBraceBlock(GLOBALS_CSS, /:focus-visible\s*\{/);
    expect(focusVisibleBlock).toContain('var(--gold-ui)');
    expect(focusVisibleBlock).not.toMatch(/var\(--gold\)/);
  });

  it('prevents light-surface #d6a644 regressions across src/app and src/components', () => {
    // Demonstrate why raw #d6a644 fails WCAG 1.4.11 (< 3.0:1) on light surfaces
    expect(contrastRatioHex('#d6a644', '#ffffff')).toBeLessThan(3.0);
    expect(contrastRatioHex('#d6a644', '#f5f8fc')).toBeLessThan(3.0);

    const filesToScan = [
      ...collectSourceFiles(path.join(REPO_ROOT, 'src', 'app')),
      ...collectSourceFiles(path.join(REPO_ROOT, 'src', 'components')),
    ];
    expect(filesToScan.length).toBeGreaterThan(0);

    const hardcodedGoldViolations: string[] = [];
    const alertBorderViolations: string[] = [];
    const styleObjectPattern = /style=\{\{[\s\S]*?\}\}/g;

    for (const filePath of filesToScan) {
      const relativePath = path.relative(REPO_ROOT, filePath).replace(/\\/g, '/');
      const source = fs.readFileSync(filePath, 'utf8');

      if (/#d6a644/i.test(source)) {
        hardcodedGoldViolations.push(relativePath);
      }

      const styleBlocks = source.match(styleObjectPattern) ?? [];
      for (const block of styleBlocks) {
        if (block.includes('var(--gold-soft)') && /borderColor\s*:\s*['"]var\(--gold\)['"]/.test(block)) {
          alertBorderViolations.push(relativePath);
        }
      }
    }

    expect(hardcodedGoldViolations, 'No hardcoded #d6a644 outside globals.css tokens').toEqual([]);
    expect(alertBorderViolations, 'No borderColor: var(--gold) on --gold-soft alert banners').toEqual([]);
  });
});

describe('Reader typography scaling and mobile tap-target ergonomics', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', {
      length: 0,
      key: () => null,
      removeItem: vi.fn(),
      setItem: vi.fn(),
      getItem: () => null,
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    document.documentElement.style.removeProperty('--reader-scale');
  });

  it('scales .prayer-text p, .prose p, and .prayer-text p.rubric consistently with --reader-scale', () => {
    const sharedReaderBlock = extractBraceBlock(GLOBALS_CSS, /\.prayer-text\s+p\s*,\s*\.prose\s+p\s*\{/);
    expect(sharedReaderBlock).toContain('font-size: calc(20px * var(--reader-scale));');

    const rubricBlock = extractBraceBlock(GLOBALS_CSS, /\.prayer-text\s+p\.rubric\s*\{/);
    expect(rubricBlock).toContain('font-size: calc(18px * var(--reader-scale));');
  });

  it('renders NovenaTracker with >= 44x44px tap targets and responsive 5+4 / 3x3 day grid', () => {
    render(
      createElement(NovenaTracker, {
        userId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        saint: {
          id: '11111111-1111-4111-8111-111111111111',
          slug: 'joseph',
          name: 'Saint Joseph',
          subtitle: 'Husband of the Blessed Virgin Mary',
          feast_month: 3,
          feast_day: 19,
        },
        novena: {
          id: 'novena-1',
          title: 'Novena to Saint Joseph',
          when_prayed: 'Traditionally prayed March 10–18.',
          opening: ['Saint Joseph, guardian of the Redeemer, pray for us.'],
          closing: ['Pray one Our Father, one Hail Mary and one Glory Be.'],
          invocation: 'Saint Joseph, pray for us.',
          days: Array.from({ length: 9 }, (_, index) => ({
            theme: `Day ${index + 1}`,
            text: `Reflection for day ${index + 1}.`,
          })),
        },
        initialCompletedDays: [true, false, false, false, false, false, false, false, false],
        initialIntention: null,
        initialHasProgressRow: true,
        initialReaderStep: 1,
      }),
    );

    const grid = screen.getByRole('group', { name: 'Novena days' });
    expect(grid).toHaveClass('max-w-[172px]', 'min-[360px]:max-w-[288px]');

    const dayButtons = within(grid).getAllByRole('button');
    expect(dayButtons).toHaveLength(9);
    for (const button of dayButtons) {
      expect(button).toHaveClass('h-12', 'w-12', 'min-h-[44px]', 'min-w-[44px]');
    }

    const backLink = screen.getByRole('link', { name: 'Back to Saint Joseph prayers' });
    expect(backLink).toHaveClass('h-11', 'w-11', 'min-h-[44px]', 'min-w-[44px]');

    const smallerTextButton = screen.getByRole('button', { name: 'Smaller text' });
    expect(smallerTextButton).toHaveClass('h-11', 'w-11', 'min-h-[44px]', 'min-w-[44px]');

    const largerTextButton = screen.getByRole('button', { name: 'Larger text' });
    expect(largerTextButton).toHaveClass('h-11', 'w-11', 'min-h-[44px]', 'min-w-[44px]');
  });

  it('renders TabBar primary navigation links with >= 44px touch target height and accessible badge', () => {
    render(createElement(TabBar, { favouriteCount: 3 }));

    const nav = screen.getByRole('navigation', { name: 'Main' });
    const links = within(nav).getAllByRole('link');
    expect(links).toHaveLength(4);

    for (const link of links) {
      expect(link).toHaveClass('min-h-[50px]');
    }

    const badge = document.getElementById('fav-badge');
    expect(badge).not.toBeNull();
    expect(badge).toHaveTextContent('3');
    expect(badge).toHaveStyle({ background: 'var(--action)', color: 'var(--action-ink)' });
  });
});
