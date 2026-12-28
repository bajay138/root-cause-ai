import net from 'node:net';

const PRIVATE_IPV4_PREFIXES = [
  '10.',
  '127.',
  '169.254.',
  '192.168.',
  '0.',
];

function isPrivate172(ip: string): boolean {
  const parts = ip.split('.');
  if (parts.length !== 4 || parts[0] !== '172') return false;
  const second = Number(parts[1]);
  return Number.isFinite(second) && second >= 16 && second <= 31;
}

export function isBlockedHost(rawHost: string): boolean {
  const host = rawHost.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === 'metadata.google.internal' ||
    host === 'metadata' ||
    host === '::1' ||
    host === '::' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  if (net.isIPv4(host)) {
    if (PRIVATE_IPV4_PREFIXES.some((p) => host.startsWith(p))) return true;
    if (isPrivate172(host)) return true;
  }
  if (net.isIPv6(host)) {
    if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80:')) {
      return true;
    }
  }
  return false;
}

export function validateExternalUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; error: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, error: 'Invalid URL format. Provide a valid https:// or http:// endpoint.' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: `Disallowed URL protocol "${parsed.protocol}". Only http: and https: are permitted.` };
  }
  if (isBlockedHost(parsed.hostname)) {
    return {
      ok: false,
      error: `Host "${parsed.hostname}" is restricted (loopback, private network, and cloud metadata addresses are blocked).`,
    };
  }
  return { ok: true, url: parsed };
}

const WRITE_SQL_PATTERN =
  /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|REPLACE|GRANT|REVOKE|MERGE|CALL|EXEC|EXECUTE|COPY|VACUUM|REINDEX|ATTACH|DETACH|PRAGMA\s+\w+\s*=)\b/i;

export function validateReadOnlyQuery(query: string): { ok: true } | { ok: false; error: string } {
  const trimmed = query.trim();
  if (!trimmed) {
    return { ok: false, error: 'Query cannot be empty.' };
  }
  // Remove SQL comments before inspecting
  const stripped = trimmed
    .replace(/--.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .trim();

  if (!stripped) {
    return { ok: false, error: 'Query contains only comments.' };
  }

  // Block multi-statement payloads
  const withoutTrailingSemicolon = stripped.replace(/;+$/, '');
  if (withoutTrailingSemicolon.includes(';')) {
    return { ok: false, error: 'Multiple SQL statements are blocked in READ-ONLY mode.' };
  }

  if (WRITE_SQL_PATTERN.test(withoutTrailingSemicolon)) {
    return {
      ok: false,
      error: 'Write or DDL SQL keyword detected. CheckAllRounder enforces strict READ-ONLY access.',
    };
  }

  if (!/^(SELECT|WITH|EXPLAIN|SHOW|DESCRIBE)\b/i.test(withoutTrailingSemicolon)) {
    return {
      ok: false,
      error: 'Only read-only queries (SELECT, WITH, EXPLAIN, SHOW, DESCRIBE) are allowed.',
    };
  }

  return { ok: true };
}

export function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}
