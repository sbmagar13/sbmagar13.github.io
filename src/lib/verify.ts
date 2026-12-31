// The reasoning behind /verify: the manifest the export carries, the
// Sigstore bundle GitHub attaches to it, and the comparison a browser can
// make between the two and the bytes it received. Pure, so the page and the
// tests agree; nothing here touches the network, the DOM or the clock. The
// fetching and the hashing happen in the component, which hands the results
// to these functions and shows what comes back.
//
// What the page can prove ends at the subject digest: it can show that the
// files match the manifest and that the manifest's SHA-256 is the one named
// in the attestation. The signature over that statement, the certificate
// from Fulcio and the inclusion proof in the log are checked by
// `gh attestation verify`, not here, and the page says so.

export const REPO = 'sbmagar13/sbmagar13.github.io';
export const REPO_URL = `https://github.com/${REPO}`;
export const SITE_HOST = 'sagarbudhathoki.com';

export const MANIFEST_PATH = '/integrity.json';
export const BUNDLE_PATH = '/integrity.sigstore.json';
export const OWN_PATH = '/verify/index.html';
export const EXTRA_PATHS: readonly string[] = ['/search.json', '/version.json'];

export const REKOR_API = 'https://rekor.sigstore.dev/api/v1/log/entries';
export const REKOR_SEARCH = 'https://search.sigstore.dev/';

// The one command that finishes the job this page starts.
export const VERIFY_COMMAND = `curl -sO https://${SITE_HOST}/integrity.json && gh attestation verify integrity.json --owner sbmagar13`;

// ---- types -------------------------------------------------------------------

/** integrity.json: one [sha256 hex, bytes] per path the site serves. */
export interface Manifest {
  v: number;
  sha: string | null;
  ref: string | null;
  builtAt: string;
  count: number;
  bytes: number;
  files: Record<string, [string, number]>;
}

/** The in-toto statement inside the DSSE envelope, the parts the page reads. */
export interface Statement {
  _type: string;
  subject: { name: string; digest: Record<string, string> }[];
  predicateType: string;
  predicate: {
    buildDefinition?: {
      externalParameters?: {
        workflow?: { ref?: string; repository?: string; path?: string };
      };
      resolvedDependencies?: { uri?: string; digest?: { gitCommit?: string } }[];
    };
    runDetails?: {
      builder?: { id?: string };
      metadata?: { invocationId?: string };
    };
  };
}

/** The Sigstore bundle as actions/attest-build-provenance writes it. */
export interface Bundle {
  mediaType?: string;
  verificationMaterial?: {
    tlogEntries?: {
      logIndex: string | number;
      integratedTime: string | number;
      logId?: { keyId?: string };
    }[];
    certificate?: { rawBytes?: string };
  };
  dsseEnvelope?: {
    payload: string;
    payloadType?: string;
    signatures?: unknown[];
  };
}

export type Match = 'pending' | 'yes' | 'no' | 'absent' | 'error';

/** One file the browser compared with the manifest. */
export interface FileCheck {
  path: string;
  /** The digest the manifest holds, or null when the path is not in it. */
  expected: string | null;
  /** The digest of the bytes received, or null until computed. */
  actual: string | null;
  /** The size the manifest holds, or the size received when it is absent. */
  bytes: number | null;
  match: Match;
}

export interface Provenance {
  builder: string | null;
  workflow: string | null;
  repository: string | null;
  commit: string | null;
  runUrl: string | null;
}

export interface TlogEntry {
  logIndex: number;
  integratedTime: number;
}

// ---- the manifest -------------------------------------------------------------

const HEX64 = /^[0-9a-f]{64}$/;

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/**
 * Takes the parsed JSON of integrity.json and returns it typed, or throws a
 * plain sentence when it is not a manifest this page understands.
 */
export function parseManifest(json: unknown): Manifest {
  if (!isRecord(json)) throw new Error('The manifest is not a JSON object.');
  if (json.v !== 1) throw new Error(`The manifest is version ${String(json.v)}; this page reads version 1.`);
  if (!isRecord(json.files)) throw new Error('The manifest has no files.');
  const files: Record<string, [string, number]> = {};
  for (const [path, entry] of Object.entries(json.files)) {
    if (!path.startsWith('/')) throw new Error(`The manifest lists a path without a leading slash: ${path}.`);
    if (!Array.isArray(entry) || typeof entry[0] !== 'string' || !HEX64.test(entry[0]) || typeof entry[1] !== 'number') {
      throw new Error(`The manifest entry for ${path} is not a digest and a size.`);
    }
    files[path] = [entry[0], entry[1]];
  }
  const count = Object.keys(files).length;
  return {
    v: 1,
    sha: typeof json.sha === 'string' && json.sha ? json.sha : null,
    ref: typeof json.ref === 'string' && json.ref ? json.ref : null,
    builtAt: typeof json.builtAt === 'string' ? json.builtAt : '',
    count: typeof json.count === 'number' ? json.count : count,
    bytes: typeof json.bytes === 'number' ? json.bytes : Object.values(files).reduce((n, f) => n + f[1], 0),
    files,
  };
}

// ---- the bundle -------------------------------------------------------------------

function fromBase64(s: string): string {
  // Sigstore writes standard base64; take the URL alphabet too, in case.
  const std = s.replace(/-/g, '+').replace(/_/g, '/');
  const padded = std + '='.repeat((4 - (std.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

/**
 * The DSSE payload of a bundle, decoded from base64 and parsed into the
 * in-toto statement, with its shape checked. Throws a plain sentence when
 * the bundle does not carry one.
 */
export function decodeStatement(bundle: unknown): Statement {
  if (!isRecord(bundle)) throw new Error('The bundle is not a JSON object.');
  const env = bundle.dsseEnvelope;
  if (!isRecord(env) || typeof env.payload !== 'string' || !env.payload) throw new Error('The bundle has no DSSE payload.');
  if (typeof env.payloadType === 'string' && env.payloadType !== 'application/vnd.in-toto+json') {
    throw new Error(`The payload is ${env.payloadType}, not an in-toto statement.`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(fromBase64(env.payload));
  } catch {
    throw new Error('The DSSE payload is not base64 JSON.');
  }
  if (!isRecord(parsed)) throw new Error('The statement is not a JSON object.');
  if (typeof parsed._type !== 'string' || !parsed._type.startsWith('https://in-toto.io/Statement/')) {
    throw new Error('The payload is not an in-toto statement.');
  }
  if (!Array.isArray(parsed.subject) || parsed.subject.length === 0) throw new Error('The statement has no subject.');
  const subject = parsed.subject.map((s: unknown) => {
    if (!isRecord(s) || !isRecord(s.digest)) throw new Error('A subject of the statement has no digest.');
    const digest: Record<string, string> = {};
    for (const [k, v] of Object.entries(s.digest)) if (typeof v === 'string') digest[k] = v.toLowerCase();
    return { name: typeof s.name === 'string' ? s.name : '', digest };
  });
  if (typeof parsed.predicateType !== 'string') throw new Error('The statement has no predicate type.');
  const predicate = isRecord(parsed.predicate) ? (parsed.predicate as Statement['predicate']) : {};
  return { _type: parsed._type, subject, predicateType: parsed.predicateType, predicate };
}

/** The SHA-256 the attestation names for its first subject, lower-case hex, or null. */
export function attestedDigest(statement: Statement): string | null {
  const d = statement.subject[0]?.digest.sha256 ?? null;
  return d && HEX64.test(d) ? d : null;
}

/** Who built it, from where, at which commit, in which run. Null where the statement is silent. */
export function provenance(statement: Statement): Provenance {
  const p = statement.predicate;
  const wf = p.buildDefinition?.externalParameters?.workflow;
  const dep = p.buildDefinition?.resolvedDependencies?.find((d) => d.digest?.gitCommit);
  return {
    builder: p.runDetails?.builder?.id ?? null,
    workflow: wf?.path ?? null,
    repository: wf?.repository ?? null,
    commit: dep?.digest?.gitCommit ?? null,
    runUrl: p.runDetails?.metadata?.invocationId ?? null,
  };
}

/** The first transparency log entry of a bundle, with its strings turned into numbers. */
export function tlog(bundle: unknown): TlogEntry | null {
  if (!isRecord(bundle) || !isRecord(bundle.verificationMaterial)) return null;
  const entries = bundle.verificationMaterial.tlogEntries;
  if (!Array.isArray(entries) || !isRecord(entries[0])) return null;
  const e = entries[0];
  const logIndex = Number(e.logIndex);
  const integratedTime = Number(e.integratedTime);
  if (!Number.isFinite(logIndex) || !Number.isFinite(integratedTime)) return null;
  return { logIndex, integratedTime };
}

/**
 * Whether what Rekor returned for a log index is the entry the bundle
 * names: the response is an object keyed by entry uuid, and its first value
 * must carry the same index and the same integration time.
 */
export function matchesLog(entry: TlogEntry, response: unknown): boolean {
  if (!isRecord(response)) return false;
  const first = Object.values(response)[0];
  if (!isRecord(first)) return false;
  return Number(first.logIndex) === entry.logIndex && Number(first.integratedTime) === entry.integratedTime;
}

export const rekorEntryUrl = (logIndex: number) => `${REKOR_API}?logIndex=${logIndex}`;
export const rekorSearchUrl = (logIndex: number) => `${REKOR_SEARCH}?logIndex=${logIndex}`;
export const commitUrl = (sha: string) => `${REPO_URL}/commit/${sha}`;

// ---- bytes ---------------------------------------------------------------------------

/** Lower-case hex of a buffer, for a digest from crypto.subtle. */
export function hex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

const MB = 1024 * 1024;

/** A size in megabytes with one decimal: "17.3 MB". */
export function fmtMB(bytes: number): string {
  return `${(bytes / MB).toFixed(1)} MB`;
}

/** A size in the unit that reads best: "812 B", "4.2 KB", "1.3 MB". */
export function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < MB) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return fmtMB(bytes);
}

const UTC = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  timeZone: 'UTC',
  hourCycle: 'h23',
});

/** Seconds since the epoch as "31 Dec 2026, 04:20:48 UTC". */
// Assembled from parts, so every engine prints the same "31 Dec 2026,
// 03:00:48 UTC" (a formatter's own joining differs between browsers).
export function fmtUtc(seconds: number): string {
  const parts = UTC.formatToParts(new Date(seconds * 1000));
  const get = (type: string) => parts.find((x) => x.type === type)?.value ?? '';
  return `${get('day')} ${get('month')} ${get('year')}, ${get('hour')}:${get('minute')}:${get('second')} UTC`;
}

// ---- which files to check -------------------------------------------------------------

const STATIC = '/_next/static/';

// A resource entry's URL is percent-encoded; the manifest holds the file
// names as they are on disk (a chunk for a [slug] route has the brackets).
function decodePath(raw: string): string {
  const path = raw.split(/[?#]/)[0];
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

/**
 * The files step 4 compares: this page's own HTML first, then every
 * same-origin resource under /_next/static/ the page loaded (the paths as
 * strings, origin already stripped; duplicates dropped, query strings
 * dropped, percent-encoding undone, the ones the manifest knows before the
 * ones it does not, each group alphabetical), then the search index and
 * version.json. The order is a function of the inputs alone, so the rows
 * never reorder between renders.
 */
export function pickFiles(manifestPaths: string[], resourcePaths: string[], ownPath: string): string[] {
  const known = new Set(manifestPaths);
  const statics = new Set<string>();
  for (const raw of resourcePaths) {
    const path = decodePath(raw);
    if (path.startsWith(STATIC) && path !== ownPath) statics.add(path);
  }
  const sorted = [...statics].sort((a, b) => {
    const ka = known.has(a) ? 0 : 1;
    const kb = known.has(b) ? 0 : 1;
    return ka - kb || (a < b ? -1 : a > b ? 1 : 0);
  });
  const out = [ownPath, ...sorted];
  for (const p of EXTRA_PATHS) if (!out.includes(p)) out.push(p);
  return out;
}

/** An unchecked row for a path, absent when the manifest does not list it. */
export function blankCheck(path: string, manifest: Manifest | null): FileCheck {
  const entry = manifest?.files[path];
  return entry
    ? { path, expected: entry[0], actual: null, bytes: entry[1], match: 'pending' }
    : { path, expected: null, actual: null, bytes: null, match: 'absent' };
}

/**
 * Two lists of checks as one, by path; a path in both keeps the later
 * result, so a full run supersedes the first pass over the same files.
 */
export function mergeChecks(first: FileCheck[], second: FileCheck[]): FileCheck[] {
  const byPath = new Map<string, FileCheck>();
  for (const c of first) byPath.set(c.path, c);
  for (const c of second) byPath.set(c.path, c);
  return [...byPath.values()];
}

// ---- the sentence --------------------------------------------------------------------------

function listOf(xs: string[]): string {
  if (xs.length <= 1) return xs.join('');
  if (xs.length <= 4) return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
  return `${xs.slice(0, 3).join(', ')} and ${xs.length - 3} more`;
}

/**
 * One sentence for a list of checks: "12 of 12 files match the manifest",
 * or "11 of 12 match; /x differs", with the paths that could not be fetched
 * and the ones the manifest does not list named after a semicolon. Rows
 * still pending make it a progress line instead.
 */
export function summarize(checks: FileCheck[]): string {
  const inManifest = checks.filter((c) => c.match !== 'absent');
  const absent = checks.filter((c) => c.match === 'absent').map((c) => c.path);
  const pending = inManifest.filter((c) => c.match === 'pending').length;
  const total = inManifest.length;
  if (total === 0) {
    return absent.length
      ? `Nothing to compare: ${listOf(absent)} ${absent.length === 1 ? 'is' : 'are'} not in the manifest.`
      : 'Nothing to compare.';
  }
  if (pending) return `Checking, ${total - pending} of ${total}.`;
  const yes = inManifest.filter((c) => c.match === 'yes').length;
  const no = inManifest.filter((c) => c.match === 'no').map((c) => c.path);
  const err = inManifest.filter((c) => c.match === 'error').map((c) => c.path);
  const tail: string[] = [];
  if (no.length) tail.push(`${listOf(no)} ${no.length === 1 ? 'differs' : 'differ'}`);
  if (err.length) tail.push(`${listOf(err)} could not be fetched`);
  if (absent.length) tail.push(`${listOf(absent)} ${absent.length === 1 ? 'is' : 'are'} not in the manifest`);
  const head =
    yes === total ? `${yes} of ${total} ${total === 1 ? 'file matches' : 'files match'} the manifest` : `${yes} of ${total} match`;
  return tail.length ? `${head}; ${tail.join('; ')}.` : `${head}.`;
}
