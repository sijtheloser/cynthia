import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

function loadEnvFiles() {
  for (const filename of ['.env.local', '.env']) {
    const filePath = path.join(process.cwd(), filename);
    if (!fs.existsSync(filePath)) continue;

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
}

loadEnvFiles();

const port = process.env.PLAYWRIGHT_PORT || '3100';
const baseUrl = process.env.PLAYWRIGHT_BASE_URL || `http://localhost:${port}`;

const childEnv = {
  ...process.env,
  PORT: port,
  NEXT_DIST_DIR: '.next-e2e',
  NEXT_PUBLIC_APP_URL: baseUrl,
  NODE_ENV: 'production',
};

const tsconfigPath = path.join(process.cwd(), 'tsconfig.json');
const tsconfigSnapshot = fs.readFileSync(tsconfigPath, 'utf8');

try {
  const buildResult = spawnSync('npx next build', {
    env: childEnv,
    shell: true,
    stdio: 'inherit',
  });

  if (buildResult.error) {
    throw buildResult.error;
  }

  if (buildResult.status !== 0) {
    process.exit(buildResult.status ?? 1);
  }
} finally {
  const currentTsconfig = fs.existsSync(tsconfigPath)
    ? fs.readFileSync(tsconfigPath, 'utf8')
    : null;
  if (currentTsconfig !== tsconfigSnapshot) {
    fs.writeFileSync(tsconfigPath, tsconfigSnapshot, 'utf8');
  }
}

const server = spawn(`npx next start -p ${port}`, {
  env: childEnv,
  shell: true,
  stdio: 'inherit',
});

function forwardSignal(signal) {
  if (!server.killed) {
    server.kill(signal);
  }
}

process.on('SIGINT', () => forwardSignal('SIGINT'));
process.on('SIGTERM', () => forwardSignal('SIGTERM'));

server.on('error', (error) => {
  globalThis.console.error('E2E web server failed to start:', error);
  process.exit(1);
});

server.on('exit', (code, signal) => {
  if (signal) {
    process.exit(0);
  }
  process.exit(code ?? 0);
});
