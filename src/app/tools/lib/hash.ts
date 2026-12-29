// Digests of the UTF-8 text through crypto.subtle (FIPS 180-4 for the SHA
// family), and three identifiers: UUID v4 and v7 (RFC 9562) and ULID. The
// random bits come from crypto.getRandomValues; the clock is passed in so
// the shape can be checked without one.

import { utf8Bytes } from './base64';

export const ALGOS = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'] as const;
export type Algo = (typeof ALGOS)[number];

// bits of output, for the label
export const ALGO_BITS: Record<Algo, number> = { 'SHA-1': 160, 'SHA-256': 256, 'SHA-384': 384, 'SHA-512': 512 };

export function toHex(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let out = '';
  for (let i = 0; i < view.length; i++) out += view[i].toString(16).padStart(2, '0');
  return out;
}

export async function digestHex(algo: Algo, text: string): Promise<string> {
  const bytes = utf8Bytes(text);
  const buf = await crypto.subtle.digest(algo, bytes as BufferSource);
  return toHex(buf);
}

export function byteLength(text: string): number {
  return utf8Bytes(text).length;
}

/* ---- UUID ------------------------------------------------------------------ */

type Fill = (bytes: Uint8Array) => Uint8Array;
const randomFill: Fill = (b) => crypto.getRandomValues(b);

function formatUuid(b: Uint8Array): string {
  const h = toHex(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// RFC 9562 section 5.4: 122 random bits, version 0100, variant 10.
export function uuidV4(fill: Fill = randomFill): string {
  if (fill === randomFill && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = fill(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  return formatUuid(b);
}

// RFC 9562 section 5.7: 48 bits of Unix milliseconds, version 0111, 12
// random bits, variant 10, 62 random bits. 74 random bits in all, and the
// time at the front so the ids sort in the order they were made.
export function uuidV7(nowMs: number, fill: Fill = randomFill): string {
  const b = fill(new Uint8Array(16));
  const ms = Math.max(0, Math.floor(nowMs));
  const hi = Math.floor(ms / 65536); // top 32 bits
  const lo = ms % 65536; // low 16 bits
  b[0] = (hi >>> 24) & 0xff;
  b[1] = (hi >>> 16) & 0xff;
  b[2] = (hi >>> 8) & 0xff;
  b[3] = hi & 0xff;
  b[4] = (lo >>> 8) & 0xff;
  b[5] = lo & 0xff;
  b[6] = (b[6] & 0x0f) | 0x70;
  b[8] = (b[8] & 0x3f) | 0x80;
  return formatUuid(b);
}

export interface UuidInfo {
  version: number;
  // RFC 9562 variant is the 10xx one; the others are legacy or reserved
  variant: 'RFC 9562' | 'NCS' | 'Microsoft' | 'reserved';
  // v7 (and only v7 here) carries a time
  timeMs: number | null;
}

export function decodeUuid(s: string): UuidInfo | null {
  const m = s.trim().toLowerCase().match(/^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})$/);
  if (!m) return null;
  const version = parseInt(m[3][0], 16);
  const v = parseInt(m[4][0], 16);
  const variant: UuidInfo['variant'] = v < 8 ? 'NCS' : v < 12 ? 'RFC 9562' : v < 14 ? 'Microsoft' : 'reserved';
  const timeMs = version === 7 ? parseInt(m[1] + m[2], 16) : null;
  return { version, variant, timeMs };
}

/* ---- ULID ------------------------------------------------------------------ */

// Crockford base32: no I, L, O or U, so a ULID survives being read aloud.
export const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

// 10 characters of time (48 bits of Unix milliseconds in 50 bits of base32,
// so the first character is 0 to 7) and 16 of randomness (80 bits).
export function ulid(nowMs: number, fill: Fill = randomFill): string {
  let ms = Math.max(0, Math.floor(nowMs));
  const time: string[] = new Array<string>(10);
  for (let i = 9; i >= 0; i--) {
    time[i] = CROCKFORD[ms % 32];
    ms = Math.floor(ms / 32);
  }
  const rand = fill(new Uint8Array(16));
  let out = time.join('');
  // 256 is a multiple of 32, so a byte mod 32 is uniform
  for (let i = 0; i < 16; i++) out += CROCKFORD[rand[i] & 31];
  return out;
}

export function decodeUlid(s: string): { timeMs: number } | null {
  const t = s.trim().toUpperCase();
  if (t.length !== 26 || /[^0-9A-HJKMNP-TV-Z]/.test(t)) return null;
  // 7ZZZZZZZZZ is 2^48 - 1; anything above overflows 48 bits
  if (CROCKFORD.indexOf(t[0]) > 7) return null;
  let ms = 0;
  for (let i = 0; i < 10; i++) ms = ms * 32 + CROCKFORD.indexOf(t[i]);
  return { timeMs: ms };
}

/* ---- remarks ----------------------------------------------------------------- */

export const EMPTY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
const MEGABYTE = 1_000_000;

const HEX_LENGTHS: Record<number, string> = { 32: 'an MD5', 40: 'a SHA-1', 64: 'a SHA-256', 96: 'a SHA-384', 128: 'a SHA-512' };

// One dry line about the input, when there is one.
export function remark(text: string, bytes: number): string | null {
  if (text.length === 0) {
    return 'Nothing typed, and still a hash: the SHA-256 of the empty string starts e3b0c442. It turns up in logs and registries whenever something hashed an empty file by mistake, which is often enough to be recognised on sight.';
  }
  if (bytes > MEGABYTE) {
    return `${(bytes / MEGABYTE).toFixed(1)} MB of text. The digests still run, here in the browser, but this is a text box. For a file, sha256sum is a terminal away and does not need the bytes to be valid UTF-8.`;
  }
  const t = text.trim();
  if (/^[0-9a-f]+$/i.test(t) && HEX_LENGTHS[t.length]) {
    return `This looks like ${HEX_LENGTHS[t.length]} digest already, ${t.length} hex characters. The values below are the hashes of those characters as text, not of whatever they were the digest of, and nothing here reverses one.`;
  }
  return null;
}
