// JWT decoding without verification. The header and payload are base64url
// encoded JSON, nothing more; this reads them and the time claims.

import { decodeBase64Url } from './base64';
import { duration } from './time';

export interface Jwt {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signature: string;
  alg: string | null;
  typ: string | null;
}

export type JwtResult = { ok: true; jwt: Jwt } | { ok: false; error: string };

export const SAMPLE_TOKEN =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJvcHMtYm90IiwibmFtZSI6IlNhbXBsZSB0b2tlbiIsImlzcyI6InNhZ2FyYnVkaGF0aG9raS5jb20iLCJpYXQiOjE3MDAwMDAwMDAsIm5iZiI6MTcwMDAwMDAwMCwiZXhwIjoxNzAwMDAzNjAwfQ.SJ5qcaSpSmBdlIc1CluNxDQhOe88fcoJ1lc1riATePI';

function decodePart(part: string, what: string): Record<string, unknown> | string {
  const decoded = decodeBase64Url(part);
  if (!decoded.ok) return `The ${what} is not valid base64url: ${decoded.error}`;
  try {
    const value: unknown = JSON.parse(decoded.text);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return `The ${what} is not a JSON object.`;
    return value as Record<string, unknown>;
  } catch {
    return `The ${what} decodes, but it is not valid JSON.`;
  }
}

export function decodeJwt(input: string): JwtResult {
  const token = input
    .trim()
    .replace(/^Bearer\s+/i, '')
    .replace(/\s+/g, '');
  if (!token) return { ok: false, error: 'Paste a token. It looks like three base64url parts joined by dots.' };

  const parts = token.split('.');
  if (parts.length !== 3) {
    return {
      ok: false,
      error: `A JWT has three parts separated by dots (header.payload.signature). This has ${parts.length}.`,
    };
  }

  const header = decodePart(parts[0], 'header');
  if (typeof header === 'string') return { ok: false, error: header };
  const payload = decodePart(parts[1], 'payload');
  if (typeof payload === 'string') return { ok: false, error: payload };

  return {
    ok: true,
    jwt: {
      header,
      payload,
      signature: parts[2],
      alg: typeof header.alg === 'string' ? header.alg : null,
      typ: typeof header.typ === 'string' ? header.typ : null,
    },
  };
}

export function pretty(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

// NumericDate is seconds since the epoch. Tokens minted with milliseconds
// by mistake are common enough to read those too.
export function claimMs(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN;
  if (!Number.isFinite(n)) return null;
  return n > 1e11 ? n : n * 1000;
}

export type TimeClaim = 'iat' | 'nbf' | 'exp';
export const TIME_CLAIMS: TimeClaim[] = ['iat', 'nbf', 'exp'];
export const TIME_CLAIM_LABEL: Record<TimeClaim, string> = {
  iat: 'Issued (iat)',
  nbf: 'Not before (nbf)',
  exp: 'Expires (exp)',
};

// "expired 2 days ago", "expires in 5 h", "valid since 3 h ago" ...
export function claimPhrase(claim: TimeClaim, ms: number, nowMs: number): string {
  const diff = ms - nowMs;
  const d = duration(diff);
  const past = diff < 0;
  switch (claim) {
    case 'exp':
      return past ? `expired ${d} ago` : `expires in ${d}`;
    case 'nbf':
      return past ? `valid since ${d} ago` : `not valid for another ${d}`;
    case 'iat':
      return past ? `issued ${d} ago` : `issued ${d} in the future (clock skew?)`;
  }
}

// One line on the token's standing right now.
export function status(jwt: Jwt, nowMs: number): string {
  const exp = claimMs(jwt.payload.exp);
  const nbf = claimMs(jwt.payload.nbf);
  if (nbf !== null && nbf > nowMs) return `Not valid yet, for another ${duration(nbf - nowMs)}`;
  if (exp === null) return 'No exp claim, so it never expires';
  return exp < nowMs ? `Expired ${duration(exp - nowMs)} ago` : `Valid for another ${duration(exp - nowMs)}`;
}

const YEAR_MS = 365 * 86_400_000;

// One dry line about the token, for the ones that deserve it.
export function remark(jwt: Jwt, nowMs: number): string | null {
  if (jwt.payload.sub === 'ops-bot' && jwt.payload.iss === 'sagarbudhathoki.com') {
    return 'The sample token. Nothing in it is secret. Yours would be, which is why it never leaves this page.';
  }
  if ((jwt.alg ?? '').toLowerCase() === 'none') {
    return 'alg: none. A door with no lock. Some libraries used to accept it, and there are postmortems about that.';
  }
  if (!jwt.signature) return 'No signature at all. Anyone could have written this, including you, just now.';
  const exp = claimMs(jwt.payload.exp);
  const iat = claimMs(jwt.payload.iat);
  if (exp === null) return 'No expiry. Valid until the heat death of the universe, or a key rotation, whichever comes first.';
  if (iat !== null && exp - iat > YEAR_MS) return 'Valid for more than a year. Long lived tokens are how a breach gets a second act.';
  if (exp < nowMs - YEAR_MS) return 'Expired over a year ago. Whatever this was for, it is over.';
  return null;
}
