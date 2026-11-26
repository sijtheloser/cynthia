const BLOCKED_AUTH_PATHS = new Set(['/login', '/auth/callback']);

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 31 || code === 127) return true;
  }
  return false;
}

/**
 * Validates post-authentication redirect targets to block open redirects
 * (e.g. //evil.com, /\evil.com, control characters) and auth redirect loops.
 */
export function safeNextPath(raw: string | null | undefined, fallback = '/'): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  if (hasControlChars(trimmed)) {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed, 'https://saintly.local');
    if (parsed.origin !== 'https://saintly.local') {
      return fallback;
    }
    if (BLOCKED_AUTH_PATHS.has(parsed.pathname) || parsed.pathname.startsWith('/auth/')) {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
