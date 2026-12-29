// dig, in the browser. Two public resolvers asked over DNS over HTTPS with
// their JSON API (the wire format is RFC 8484; the JSON shape is each
// resolver's own, and the two agree closely enough to read with one parser).
// Everything here is pure except lookup(), which does the fetch.

export const TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SOA', 'CAA', 'PTR'] as const;
export type RecordType = (typeof TYPES)[number];

// RR type numbers from the IANA DNS parameters registry (RFC 1035 for the
// originals, RFC 3596 for AAAA, RFC 8659 for CAA). Answers come back
// numeric, and a CNAME chain brings types you did not ask for.
const TYPE_NAMES: Record<number, string> = {
  1: 'A',
  2: 'NS',
  5: 'CNAME',
  6: 'SOA',
  12: 'PTR',
  15: 'MX',
  16: 'TXT',
  28: 'AAAA',
  33: 'SRV',
  35: 'NAPTR',
  43: 'DS',
  46: 'RRSIG',
  47: 'NSEC',
  48: 'DNSKEY',
  50: 'NSEC3',
  51: 'NSEC3PARAM',
  52: 'TLSA',
  64: 'SVCB',
  65: 'HTTPS',
  99: 'SPF',
  257: 'CAA',
};

export function typeName(n: number): string {
  return TYPE_NAMES[n] ?? `TYPE${n}`;
}

// RCODEs: 0 to 5 are RFC 1035 section 4.1.1, 6 to 10 came with dynamic
// update (RFC 2136). The JSON API reports the number in Status.
const STATUS_NAMES: Record<number, string> = {
  0: 'NOERROR',
  1: 'FORMERR',
  2: 'SERVFAIL',
  3: 'NXDOMAIN',
  4: 'NOTIMP',
  5: 'REFUSED',
  6: 'YXDOMAIN',
  7: 'YXRRSET',
  8: 'NXRRSET',
  9: 'NOTAUTH',
  10: 'NOTZONE',
};

export function statusName(n: number): string {
  return STATUS_NAMES[n] ?? `RCODE ${n}`;
}

export const STATUS_MEANING: Record<string, string> = {
  NOERROR: 'the query succeeded',
  FORMERR: 'the server could not parse the query',
  SERVFAIL: 'the resolver failed to get an answer',
  NXDOMAIN: 'the name does not exist',
  NOTIMP: 'the server does not support that query',
  REFUSED: 'the server refused to answer',
};

export interface Answer {
  name: string;
  type: number;
  ttl: number;
  data: string;
}

export interface Resolver {
  name: 'Cloudflare' | 'Google';
  url: (name: string, type: RecordType) => string;
}

export const RESOLVERS: Resolver[] = [
  {
    name: 'Cloudflare',
    url: (name, type) => `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`,
  },
  {
    name: 'Google',
    url: (name, type) => `https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${type}`,
  },
];

export interface DnsResponse {
  status: number;
  ad: boolean;
  tc: boolean;
  answers: Answer[];
  authority: Answer[];
  comment: string | null;
}

export type Lookup =
  | { ok: true; resolver: Resolver['name']; ms: number; response: DnsResponse }
  | { ok: false; resolver: Resolver['name']; ms: number; error: string };

function asAnswers(value: unknown): Answer[] {
  if (!Array.isArray(value)) return [];
  const out: Answer[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.name !== 'string' || typeof r.type !== 'number' || typeof r.data !== 'string') continue;
    out.push({ name: r.name, type: r.type, ttl: typeof r.TTL === 'number' ? r.TTL : 0, data: r.data });
  }
  return out;
}

// Cloudflare sends Comment as an array (its Extended DNS Errors live
// there), Google as a string. Either way it is the only place a SERVFAIL
// explains itself.
export function parseResponse(json: unknown): DnsResponse | null {
  if (!json || typeof json !== 'object') return null;
  const r = json as Record<string, unknown>;
  if (typeof r.Status !== 'number') return null;
  const comment = Array.isArray(r.Comment)
    ? r.Comment.filter((c): c is string => typeof c === 'string').join(' ')
    : typeof r.Comment === 'string'
      ? r.Comment
      : '';
  return {
    status: r.Status,
    ad: r.AD === true,
    tc: r.TC === true,
    answers: asAnswers(r.Answer),
    authority: asAnswers(r.Authority),
    comment: comment.trim() || null,
  };
}

export async function lookup(resolver: Resolver, name: string, type: RecordType, signal?: AbortSignal): Promise<Lookup> {
  const start = performance.now();
  const elapsed = () => Math.round(performance.now() - start);
  try {
    const res = await fetch(resolver.url(name, type), {
      headers: { accept: 'application/dns-json' },
      signal,
    });
    if (!res.ok) {
      return { ok: false, resolver: resolver.name, ms: elapsed(), error: `${resolver.name} answered HTTP ${res.status}.` };
    }
    const parsed = parseResponse(await res.json());
    if (!parsed) {
      return { ok: false, resolver: resolver.name, ms: elapsed(), error: `${resolver.name} sent something that is not a DNS JSON response.` };
    }
    return { ok: true, resolver: resolver.name, ms: elapsed(), response: parsed };
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    return {
      ok: false,
      resolver: resolver.name,
      ms: elapsed(),
      error: `Could not reach ${resolver.name}. The network is down, or something between you and it is blocking DNS over HTTPS.`,
    };
  }
}

/* ---- addresses ----------------------------------------------------------- */

export function parseIPv4(text: string): number[] | null {
  const m = text.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const octets = m.slice(1, 5).map(Number);
  return octets.every((o) => o <= 255) ? octets : null;
}

// Eight 16-bit groups, with :: expansion and an embedded IPv4 tail
// (::ffff:1.2.3.4) handled. A zone index (%eth0) is not an address here.
export function parseIPv6(text: string): number[] | null {
  if (!/^[0-9a-fA-F:.]+$/.test(text) || !text.includes(':')) return null;
  const halves = text.split('::');
  if (halves.length > 2) return null;
  const parse = (part: string): number[] | null => {
    if (part === '') return [];
    const groups: number[] = [];
    const pieces = part.split(':');
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i];
      if (p.includes('.')) {
        if (i !== pieces.length - 1) return null;
        const v4 = parseIPv4(p);
        if (!v4) return null;
        groups.push((v4[0] << 8) | v4[1], (v4[2] << 8) | v4[3]);
      } else {
        if (!/^[0-9a-fA-F]{1,4}$/.test(p)) return null;
        groups.push(parseInt(p, 16));
      }
    }
    return groups;
  };
  const head = parse(halves[0]);
  const tail = halves.length === 2 ? parse(halves[1]) : [];
  if (!head || !tail) return null;
  if (halves.length === 2) {
    const missing = 8 - head.length - tail.length;
    if (missing < 1) return null;
    return [...head, ...new Array<number>(missing).fill(0), ...tail];
  }
  return head.length === 8 ? head : null;
}

// 1.1.1.1 becomes 1.1.1.1.in-addr.arpa (RFC 1035 section 3.5); an IPv6
// address becomes its 32 nibbles reversed under ip6.arpa (RFC 3596).
export function reverseName(ip: string): string | null {
  const v4 = parseIPv4(ip);
  if (v4) return `${v4.slice().reverse().join('.')}.in-addr.arpa`;
  const v6 = parseIPv6(ip);
  if (v6) {
    const nibbles = v6.map((g) => g.toString(16).padStart(4, '0')).join('');
    return `${nibbles.split('').reverse().join('.')}.ip6.arpa`;
  }
  return null;
}

/* ---- names --------------------------------------------------------------- */

const MAX_NAME = 253;
const MAX_LABEL = 63;

export type NameResult = { ok: true; name: string } | { ok: false; error: string };

// RFC 1123 section 2.1 hostnames: labels of letters, digits and hyphens,
// 1 to 63 characters, not starting or ending with a hyphen, 253 characters
// in all. Underscore labels are allowed through because DNS itself does not
// mind (RFC 2181 section 11) and _dmarc is half the reason to run TXT.
export function validateName(input: string): NameResult {
  let t = input.trim();
  if (!t) return { ok: false, error: 'Type a hostname, like example.com, or an IP address for a PTR lookup.' };

  // A pasted URL is a hostname with extra steps.
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) {
    try {
      t = new URL(t).hostname;
    } catch {
      return { ok: false, error: 'That looks like a URL, but not one with a hostname in it.' };
    }
  }
  t = t.replace(/\.$/, '').toLowerCase();

  // Non-ASCII goes through the URL parser, which applies IDNA and gives
  // back the xn-- form the resolvers want.
  if (/[^\x20-\x7e]/.test(t)) {
    try {
      t = new URL(`http://${t}/`).hostname.replace(/\.$/, '');
    } catch {
      return { ok: false, error: 'Could not convert that name to its xn-- (punycode) form.' };
    }
  }

  if (t.length > MAX_NAME) {
    return { ok: false, error: `A name is at most ${MAX_NAME} characters (RFC 1123). This one is ${t.length}.` };
  }
  if (/^[\d.]+$/.test(t)) {
    return { ok: false, error: 'That is nearly an IPv4 address. Four numbers from 0 to 255, separated by dots.' };
  }
  if (t.includes(':')) {
    return { ok: false, error: 'That is nearly an IPv6 address, but it does not parse as one.' };
  }
  const labels = t.split('.');
  for (const label of labels) {
    if (label.length === 0) return { ok: false, error: 'An empty label: two dots in a row, or a leading dot.' };
    if (label.length > MAX_LABEL) {
      return { ok: false, error: `A label is at most ${MAX_LABEL} characters (RFC 1123). "${label.slice(0, 20)}..." is ${label.length}.` };
    }
    if (!/^[a-z0-9_-]+$/.test(label)) {
      const bad = label.match(/[^a-z0-9_-]/);
      return {
        ok: false,
        error: `"${bad ? bad[0] : '?'}" is not allowed in a hostname. Letters, digits and hyphens only (RFC 1123).`,
      };
    }
    if (label.startsWith('-') || label.endsWith('-')) {
      return { ok: false, error: `A label cannot start or end with a hyphen (RFC 1123): "${label}".` };
    }
  }
  return { ok: true, name: t };
}

export interface Plan {
  // the name actually sent
  name: string;
  type: RecordType;
  // for a PTR of a typed address, the address
  address?: string;
}

export type PlanResult = { ok: true; plan: Plan } | { ok: false; error: string };

// What to ask. A typed IP address is reversed and asked as PTR whatever
// the selector says, since no other type makes sense for an address.
export function plan(input: string, type: RecordType): PlanResult {
  const t = input.trim().replace(/\.$/, '');
  const reversed = reverseName(t);
  if (reversed) return { ok: true, plan: { name: reversed, type: 'PTR', address: t } };
  const v = validateName(input);
  if (!v.ok) return v;
  if (type === 'PTR' && !/\.(in-addr|ip6)\.arpa$/.test(v.name)) {
    return {
      ok: false,
      error: 'PTR wants an IP address (it is reversed for you), or a name that already ends in in-addr.arpa or ip6.arpa.',
    };
  }
  return { ok: true, plan: { name: v.name, type } };
}

/* ---- reading answers ----------------------------------------------------- */

// "5 min", "1 h", "1 day", "about 18 min"
export function ttlSpan(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} s`;
  const exact = (unit: number, one: string, many: string) => {
    const n = s / unit;
    return n === 1 ? `1 ${one}` : `${n} ${many}`;
  };
  if (s % 86400 === 0) return exact(86400, 'day', 'days');
  if (s % 3600 === 0) return exact(3600, 'h', 'h');
  if (s % 60 === 0) return exact(60, 'min', 'min');
  if (s < 3600) return `about ${Math.round(s / 60)} min`;
  if (s < 86400) return `about ${(s / 3600).toFixed(1).replace(/\.0$/, '')} h`;
  return `about ${(s / 86400).toFixed(1).replace(/\.0$/, '')} days`;
}

// Cloudflare quotes TXT strings and leaves names bare; Google does the
// reverse. Strip both before saying the two disagree.
function canon(a: Answer): string {
  const name = a.name.toLowerCase().replace(/\.$/, '');
  const data = a.data
    .replace(/"/g, '')
    .split(/\s+/)
    .map((tok) => tok.replace(/\.$/, '').toLowerCase())
    .join(' ')
    .trim();
  return `${name} ${a.type} ${data}`;
}

export function answerSet(answers: Answer[]): string[] {
  return answers.map(canon).sort();
}

export function sameAnswers(a: Answer[], b: Answer[]): boolean {
  const x = answerSet(a);
  const y = answerSet(b);
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

// TXT data without the quoting, for reading.
export function txtText(data: string): string {
  return data.replace(/^"|"$/g, '').replace(/"\s*"/g, '');
}

// The equivalent command, for the terminal.
export function digCommand(p: Plan): string {
  return p.address ? `dig -x ${p.address}` : `dig ${p.name} ${p.type}`;
}

interface MailProvider {
  match: RegExp;
  name: string;
}

// MX hosts of the big mail services. "Going by the MX hosts" is as far as
// this goes; who runs the mailbox behind them is their business.
const MAIL_PROVIDERS: MailProvider[] = [
  { match: /\.google\.com$|\.googlemail\.com$/, name: 'Google (Gmail or Google Workspace)' },
  { match: /\.protection\.outlook\.com$|\.olc\.protection\.outlook\.com$/, name: 'Microsoft 365' },
  { match: /\.pphosted\.com$|\.ppe-hosted\.com$/, name: 'Proofpoint' },
  { match: /\.mimecast\.com$|\.mimecast\.co\.za$/, name: 'Mimecast' },
  { match: /\.messagingengine\.com$/, name: 'Fastmail' },
  { match: /\.zoho\.com$|\.zoho\.eu$/, name: 'Zoho Mail' },
  { match: /\.protonmail\.ch$/, name: 'Proton Mail' },
  { match: /\.icloud\.com$/, name: 'iCloud Mail' },
  { match: /\.mx\.cloudflare\.net$/, name: 'Cloudflare Email Routing' },
  { match: /\.inbound-smtp\.[a-z0-9-]+\.amazonaws\.com$/, name: 'Amazon SES' },
  { match: /\.mailgun\.org$/, name: 'Mailgun' },
  { match: /\.secureserver\.net$/, name: 'GoDaddy' },
];

export function mailProvider(answers: Answer[]): string | null {
  const hosts = answers
    .filter((a) => a.type === 15)
    .map((a) => a.data.split(/\s+/).pop()?.replace(/\.$/, '').toLowerCase() ?? '');
  if (hosts.length === 0) return null;
  for (const p of MAIL_PROVIDERS) {
    if (hosts.every((h) => p.match.test(h))) return p.name;
  }
  return null;
}

// Lowest TTL across the answers, or null when there are none.
export function minTtl(answers: Answer[]): number | null {
  if (answers.length === 0) return null;
  return answers.reduce((m, a) => Math.min(m, a.ttl), Infinity);
}

// One dry line about the result, when there is one worth saying. The
// optional aExists says whether an A record was found when AAAA came back
// empty; the component asks for it after the fact.
export function remark(p: Plan, lookups: Lookup[], aExists: boolean | null = null): string | null {
  const good = lookups.filter((l): l is Extract<Lookup, { ok: true }> => l.ok);
  if (good.length === 0) return null;
  const statuses = good.map((l) => l.response.status);
  if (statuses.includes(2)) {
    return 'SERVFAIL. The resolver could not get an answer it trusts. Often that is DNSSEC: a signature expired or a DS record points at a key that is gone. dig +cd, which turns checking off, would show whether the records are there underneath.';
  }
  if (statuses.includes(3)) {
    return 'NXDOMAIN. The name does not exist, according to the servers responsible for the zone. A typo, a record that was never created, or a domain that lapsed. Negative answers are cached too (RFC 2308), so a fix takes a while to show.';
  }
  const answers = good[0].response.answers;
  const ofType = answers.filter((a) => a.type === typeNumber(p.type));

  if (p.type === 'CAA' && ofType.length > 0) {
    return 'CAA records (RFC 8659). Only the certificate authorities named here may issue for this name, and every CA has had to check since 2017. issuewild covers wildcards, iodef says where to report a refused request.';
  }
  if (p.type === 'TXT') {
    const texts = ofType.map((a) => txtText(a.data));
    const spf = texts.filter((t) => /^v=spf1\b/i.test(t));
    const dmarc = texts.find((t) => /^v=DMARC1\b/i.test(t));
    if (/^_dmarc\./.test(p.name) && dmarc) {
      const policy = dmarc.match(/\bp=(none|quarantine|reject)\b/i)?.[1]?.toLowerCase();
      const line =
        policy === 'reject'
          ? 'p=reject: the domain asks receivers to refuse mail that fails both SPF and DKIM alignment.'
          : policy === 'quarantine'
            ? 'p=quarantine: the domain asks receivers to put mail that fails alignment in spam rather than the inbox.'
            : policy === 'none'
              ? 'p=none: nothing is blocked yet, this is report only mode. The reports in rua= say who is sending as you.'
              : 'No p= tag, which RFC 7489 requires, so receivers treat the record as invalid.';
      return `A DMARC record (RFC 7489). ${line}`;
    }
    if (/^_dmarc\./.test(p.name) && ofType.length === 0 && statuses.every((s) => s === 0)) {
      return 'No DMARC record. Without one, receivers have no policy for mail that fails SPF and DKIM, and nobody gets the reports.';
    }
    if (spf.length > 1) {
      return `${spf.length} SPF records. RFC 7208 section 3.2 allows one; receivers treat more than one as a permanent error, which fails every message.`;
    }
    if (spf.length === 1) {
      const all = spf[0].match(/([-~?+]?)all\s*$/i)?.[1] ?? '';
      const tail =
        all === '-'
          ? '-all at the end means everyone else is refused.'
          : all === '~'
            ? '~all at the end is a soft fail: unlisted senders are marked, not refused.'
            : all === '?'
              ? '?all at the end is neutral, which says nothing at all.'
              : '';
      return `An SPF record (RFC 7208). It names who may send mail for this domain. ${tail} More than 10 DNS lookups inside it and receivers give up with a permerror (section 4.6.4).`.replace(/\s{2,}/g, ' ');
    }
  }
  if (p.type === 'MX' && ofType.length > 0) {
    if (ofType.length === 1 && /^0\s+\.?$/.test(ofType[0].data.trim())) {
      return 'A null MX (RFC 7505): the domain says, on the record, that it never receives mail. Senders can drop it on the spot instead of retrying for days.';
    }
    const provider = mailProvider(ofType);
    if (provider) {
      return `Going by the MX hosts, mail for this domain is handled by ${provider}. The lowest preference number is tried first; the others are fallbacks.`;
    }
  }
  if (p.type === 'AAAA' && ofType.length === 0 && statuses.every((s) => s === 0)) {
    if (aExists === true) {
      return 'No AAAA record, but there is an A record: IPv4 only. NOERROR with an empty answer is what RFC 2308 calls NODATA, the name exists, just not with this type.';
    }
    if (aExists === false) {
      return 'No AAAA and no A either. The name exists (NOERROR, not NXDOMAIN), so it holds other record types; it just does not point at an address.';
    }
    return 'No AAAA record. NOERROR with an empty answer means the name exists with other record types, which RFC 2308 calls NODATA.';
  }
  const apex = p.name.split('.').length === 2;
  if (apex && answers.some((a) => a.type === 5 && a.name.replace(/\.$/, '') === p.name)) {
    return 'A CNAME at the apex. RFC 1034 section 3.6.2 says a name with a CNAME may hold nothing else, and an apex must hold SOA and NS, so this breaks the zone. Providers that offer it (ALIAS, ANAME, flattening) answer with A records instead, which is why this is rare to see in the wild.';
  }
  const ttl = minTtl(answers);
  if (ttl !== null && ttl <= 60) {
    return `A TTL of ${ttl} seconds. Low TTLs are set before a migration so the switch is quick, and then never raised again, so every client asks again every minute. Resolvers also report the time left in their cache, not the zone value, so a low number can be an old one.`;
  }
  if (ofType.length === 0 && answers.length === 0 && statuses.every((s) => s === 0)) {
    return `NOERROR with no answers, which RFC 2308 calls NODATA: the name exists, but it has no ${p.type} record.`;
  }
  return null;
}

export function typeNumber(type: RecordType): number {
  const entry = Object.entries(TYPE_NAMES).find(([, v]) => v === type);
  return entry ? Number(entry[0]) : 0;
}
