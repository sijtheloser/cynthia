import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const SOURCE_DIR = process.cwd();
const DEFAULT_TARGET_DIR = path.resolve(SOURCE_DIR, '..', 'saintly-clean');

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const targetArg = args.find((arg) => arg.startsWith('--target='));
const targetDir = targetArg ? path.resolve(targetArg.slice('--target='.length)) : DEFAULT_TARGET_DIR;

// Strict allowlist of production files & directories mirrored from dev -> saintly-clean.
// Never copies docs/, tasks/, prototype/, AGENTS.md, handoff.md, .agents/, .claude/, .env*, or imports/*
const ALLOWLIST_DIRS = [
  'src',
  'public/icons',
  'scripts',
  'supabase/migrations',
  'supabase/templates',
  'tests',
  'e2e',
  '.github',
];

const ALLOWLIST_FILES = [
  '.env.example',
  '.gitignore',
  'CONTRIBUTING.md',
  'README.md',
  'next.config.ts',
  'package.json',
  'package-lock.json',
  'playwright.config.ts',
  'postcss.config.mjs',
  'supabase/config.toml',
  'vercel.json',
  'vitest.integration.config.ts',
];

const EXCLUDED_RELATIVE_PATHS = new Set([
  'scripts/export-to-staging.mjs',
]);

function sanitizeExportText(relPath, content) {
  if (relPath === 'src/lib/saints/calendar-ledger.ts') {
    return content.replace(
      '> `/add-saint` and `/swarm` read this ledger first to skip dates that already exist in Supabase.',
      '> Used by `scripts/upsert-saint.ts` to identify calendar dates already populated in Supabase.',
    );
  }
  return content;
}

function walkFiles(baseDir, relDir) {
  const fullDir = path.join(baseDir, relDir);
  if (!fs.existsSync(fullDir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(fullDir, { withFileTypes: true })) {
    const relPath = path.posix.join(relDir.replace(/\\/g, '/'), entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(baseDir, relPath));
    } else if (entry.isFile()) {
      results.push(relPath);
    }
  }
  return results;
}

function filesEqual(a, b) {
  if (!fs.existsSync(a) || !fs.existsSync(b)) return false;
  return fs.readFileSync(a).equals(fs.readFileSync(b));
}

function main() {
  if (!fs.existsSync(targetDir)) {
    throw new Error(`Target staging repo not found at: ${targetDir}`);
  }
  if (!fs.existsSync(path.join(targetDir, '.git'))) {
    throw new Error(`Target directory is not a Git repository: ${targetDir}`);
  }

  const branch = execFileSync('git', ['-C', targetDir, 'rev-parse', '--abbrev-ref', 'HEAD'], {
    encoding: 'utf8',
  }).trim();

  if (branch === 'main') {
    throw new Error(
      `Refusing to export while ${targetDir} is on branch "main". Run "git -C ${targetDir} checkout staging" first!`,
    );
  }

  const desiredRelPaths = new Set();

  for (const relFile of ALLOWLIST_FILES) {
    if (fs.existsSync(path.join(SOURCE_DIR, relFile)) && !EXCLUDED_RELATIVE_PATHS.has(relFile)) {
      desiredRelPaths.add(relFile);
    }
  }

  for (const relDir of ALLOWLIST_DIRS) {
    for (const relFile of walkFiles(SOURCE_DIR, relDir)) {
      if (!EXCLUDED_RELATIVE_PATHS.has(relFile)) {
        desiredRelPaths.add(relFile);
      }
    }
  }

  let copied = 0;
  let deleted = 0;

  // Copy added/modified files
  for (const relPath of [...desiredRelPaths].sort()) {
    const srcPath = path.join(SOURCE_DIR, relPath);
    const dstPath = path.join(targetDir, relPath);

    // Preserve package.json without dev-only export:staging script
    if (relPath === 'package.json') {
      const pkg = JSON.parse(fs.readFileSync(srcPath, 'utf8'));
      if (pkg.scripts && 'export:staging' in pkg.scripts) {
        delete pkg.scripts['export:staging'];
      }
      const nextContent = JSON.stringify(pkg, null, 2);
      const prevContent = fs.existsSync(dstPath)
        ? fs.readFileSync(dstPath, 'utf8').replace(/\r\n/g, '\n').trimEnd()
        : '';
      if (nextContent !== prevContent) {
        copied += 1;
        console.log(`${dryRun ? '[dry-run] update' : 'update'}  ${relPath}`);
        if (!dryRun) {
          fs.writeFileSync(dstPath, `${nextContent}\n`, 'utf8');
        }
      }
      continue;
    }

    if (relPath === 'src/lib/saints/calendar-ledger.ts') {
      const nextText = sanitizeExportText(relPath, fs.readFileSync(srcPath, 'utf8'));
      const prevText = fs.existsSync(dstPath) ? fs.readFileSync(dstPath, 'utf8') : '';
      if (nextText.replace(/\r\n/g, '\n') !== prevText.replace(/\r\n/g, '\n')) {
        copied += 1;
        console.log(`${dryRun ? '[dry-run] update' : 'update'}  ${relPath}`);
        if (!dryRun) {
          fs.writeFileSync(dstPath, nextText, 'utf8');
        }
      }
      continue;
    }

    if (!filesEqual(srcPath, dstPath)) {
      copied += 1;
      console.log(`${dryRun ? '[dry-run] copy' : 'copy'}    ${relPath}`);
      if (!dryRun) {
        fs.mkdirSync(path.dirname(dstPath), { recursive: true });
        fs.copyFileSync(srcPath, dstPath);
      }
    }
  }

  // Delete files removed from allowlisted directories
  for (const relDir of ALLOWLIST_DIRS) {
    for (const existingRel of walkFiles(targetDir, relDir)) {
      if (!desiredRelPaths.has(existingRel)) {
        deleted += 1;
        console.log(`${dryRun ? '[dry-run] delete' : 'delete'}  ${existingRel}`);
        if (!dryRun) {
          fs.unlinkSync(path.join(targetDir, existingRel));
        }
      }
    }
  }

  console.log(
    `\n${dryRun ? 'Dry-run summary' : 'Export complete'} (${branch} @ ${targetDir}): ${copied} updated/copied, ${deleted} removed.`,
  );

  if (!dryRun) {
    console.log('\nReview your diff in saintly-clean before committing and pushing:');
    const status = execFileSync('git', ['-C', targetDir, 'status', '-s'], { encoding: 'utf8' }).trim();
    console.log(status || '(working tree clean)');
  }
}

main();
