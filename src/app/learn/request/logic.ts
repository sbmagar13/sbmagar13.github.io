// Pure helpers for "This page, timed". Everything here takes plain numbers
// (the fields of a PerformanceNavigationTiming or PerformanceResourceTiming
// entry, copied out) so it can be checked from node without a browser.

import { PHASES, type PhaseId, type SectionId } from './content';

// The fields we read from a timing entry. Document-only fields are optional
// so a fetch's resource entry fits the same shape.
export interface Timing {
  name: string;
  startTime: number;
  redirectStart?: number;
  redirectEnd?: number;
  fetchStart: number;
  domainLookupStart: number;
  domainLookupEnd: number;
  connectStart: number;
  secureConnectionStart: number;
  connectEnd: number;
  requestStart: number;
  responseStart: number;
  responseEnd: number;
  domContentLoadedEventEnd?: number;
  loadEventEnd?: number;
  transferSize: number;
  encodedBodySize: number;
  decodedBodySize: number;
  nextHopProtocol: string;
  type?: string;
  redirectCount?: number;
  // Chromium only: '' | 'cache' | 'navigational-prefetch'.
  deliveryType?: string;
  initiatorType?: string;
  duration?: number;
}

export interface Span {
  id: PhaseId;
  // Milliseconds from the entry's startTime.
  start: number;
  end: number;
  // The browser has not recorded the end yet (load has not fired).
  pending?: boolean;
}

// --- spans -------------------------------------------------------------------

// Cut one entry into the phases of the waterfall. Times are relative to the
// entry's own start, so a navigation starts at 0 and a fetch at its start.
// Phases the browser did not record (zeros) collapse to a point at 0.
export function spansOf(t: Timing): Span[] {
  const z = t.startTime;
  const rel = (v: number | undefined) => (v !== undefined && v > 0 ? Math.max(0, v - z) : 0);
  const tls = t.secureConnectionStart > 0;
  const dcl = t.domContentLoadedEventEnd ?? 0;
  const load = t.loadEventEnd ?? 0;
  const parseEnd = dcl > 0 ? rel(dcl) : rel(t.responseEnd);
  const raw: Span[] = [
    { id: 'redirect', start: rel(t.redirectStart), end: rel(t.redirectEnd) },
    { id: 'dns', start: rel(t.domainLookupStart), end: rel(t.domainLookupEnd) },
    { id: 'tcp', start: rel(t.connectStart), end: tls ? rel(t.secureConnectionStart) : rel(t.connectEnd) },
    { id: 'tls', start: tls ? rel(t.secureConnectionStart) : 0, end: tls ? rel(t.connectEnd) : 0 },
    { id: 'ttfb', start: rel(t.requestStart), end: rel(t.responseStart) },
    { id: 'download', start: rel(t.responseStart), end: rel(t.responseEnd) },
    { id: 'parse', start: rel(t.responseEnd), end: parseEnd, pending: dcl <= 0 },
    { id: 'load', start: parseEnd, end: load > 0 ? rel(load) : parseEnd, pending: load <= 0 },
  ];
  return raw.map((s) => ({ ...s, end: Math.max(s.start, s.end) }));
}

export function ms(spans: Span[], id: PhaseId): number {
  const s = spans.find((x) => x.id === id);
  return s ? s.end - s.start : 0;
}

export function spanOf(spans: Span[], id: PhaseId): Span | undefined {
  return spans.find((x) => x.id === id);
}

// The far edge of the drawing: the latest end among the spans.
export function totalMs(spans: Span[]): number {
  return spans.reduce((m, s) => Math.max(m, s.end), 0);
}

// --- what kind of load was it -------------------------------------------------

export type Delivery = 'network' | 'cache' | 'revalidated' | 'unknown';

// Resource Timing reports transferSize 0 for a copy read from the HTTP
// cache; a 304 shows up as headers only, fewer bytes than the body.
export function deliveryOf(t: Pick<Timing, 'transferSize' | 'encodedBodySize' | 'deliveryType'>): Delivery {
  if (t.deliveryType === 'cache') return 'cache';
  if (t.transferSize > 0 && t.encodedBodySize > 0 && t.transferSize < t.encodedBodySize) return 'revalidated';
  if (t.transferSize > 0) return 'network';
  if (t.transferSize === 0 && t.encodedBodySize > 0) return 'cache';
  return 'unknown';
}

export type Connection = 'fresh' | 'reused' | 'unknown';

// A persistent connection reports DNS and connect as zero-length spans; a
// browser that hides the detail reports requestStart as 0 as well.
export function connectionOf(spans: Span[], t: Pick<Timing, 'requestStart'>): Connection {
  const handshake = ms(spans, 'dns') + ms(spans, 'tcp') + ms(spans, 'tls');
  if (handshake > 0) return 'fresh';
  if (t.requestStart > 0) return 'reused';
  return 'unknown';
}

export function protocolLabel(p: string | undefined): string {
  if (!p) return 'not disclosed';
  const known: Record<string, string> = {
    h3: 'HTTP/3',
    h2: 'HTTP/2',
    'http/1.1': 'HTTP/1.1',
    'http/1.0': 'HTTP/1.0',
    'http/0.9': 'HTTP/0.9',
  };
  if (known[p]) return known[p];
  if (p.startsWith('h3')) return 'HTTP/3';
  return p;
}

export function navTypeLabel(type: string | undefined): string {
  switch (type) {
    case 'reload':
      return 'a reload';
    case 'back_forward':
      return 'back or forward';
    case 'prerender':
      return 'a prerender';
    default:
      return 'a normal navigation';
  }
}

export function deliveryLabel(d: Delivery): string {
  switch (d) {
    case 'cache':
      return 'your cache';
    case 'revalidated':
      return 'your cache, after the server confirmed it';
    case 'network':
      return 'the network';
    default:
      return 'not disclosed';
  }
}

// --- formatting -----------------------------------------------------------------

export function fmtMs(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return '0 ms';
  if (v < 10) return `${v.toFixed(1)} ms`;
  if (v < 1000) return `${Math.round(v)} ms`;
  return `${(v / 1000).toFixed(v < 10_000 ? 2 : 1)} s`;
}

export function fmtBytes(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  if (n < 1000) return `${Math.round(n)} B`;
  if (n < 100_000) return `${(n / 1000).toFixed(1)} kB`;
  if (n < 1_000_000) return `${Math.round(n / 1000)} kB`;
  return `${(n / 1_000_000).toFixed(2)} MB`;
}

// --- the time axis ---------------------------------------------------------------

export interface Axis {
  max: number;
  ticks: number[];
}

// A round number at or above the far edge, with evenly spaced ticks that
// are themselves round.
export function axisFor(far: number): Axis {
  const v = far > 0 ? far : 100;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const steps: [number, number][] = [
    [1, 5],
    [2, 4],
    [4, 4],
    [5, 5],
    [8, 4],
    [10, 5],
  ];
  for (const [k, n] of steps) {
    const max = k * p;
    if (max >= v) {
      return { max, ticks: Array.from({ length: n + 1 }, (_, i) => (max * i) / n) };
    }
  }
  return { max: 10 * p, ticks: [0, 2 * p, 4 * p, 6 * p, 8 * p, 10 * p] };
}

export function pct(v: number, max: number): number {
  if (max <= 0) return 0;
  return Math.max(0, Math.min(100, (v / max) * 100));
}

// --- the rest of the load ----------------------------------------------------------

export type Kind = 'font' | 'script' | 'style' | 'image' | 'other';

export const KIND_LABEL: Record<Kind, string> = {
  font: 'Fonts',
  script: 'Scripts',
  style: 'Stylesheets',
  image: 'Images',
  other: 'Everything else',
};

export function kindOf(url: string, initiatorType: string | undefined): Kind {
  const path = url.split('?')[0].split('#')[0].toLowerCase();
  if (/\.(woff2?|ttf|otf)$/.test(path)) return 'font';
  if (/\.m?js$/.test(path) || initiatorType === 'script') return 'script';
  if (/\.css$/.test(path) || initiatorType === 'css' || initiatorType === 'link') return 'style';
  if (/\.(png|jpe?g|gif|webp|avif|svg|ico)$/.test(path) || initiatorType === 'img') return 'image';
  return 'other';
}

export interface KindSummary {
  kind: Kind;
  count: number;
  // transferSize summed: what crossed the network.
  bytes: number;
  // Entries that reported zero bytes (cache, or a cross-origin host that
  // does not disclose them).
  undisclosed: number;
  // When the last of them finished, from navigation start.
  end: number;
}

export interface ResourceSummary {
  kinds: KindSummary[];
  count: number;
  bytes: number;
  undisclosed: number;
  lastEnd: number;
  thirdParty: { count: number; hosts: string[] };
}

export function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
}

// Fold the page's resource entries by kind. `origin` is the page's own
// origin, so requests to other hosts can be counted honestly.
export function summarizeResources(entries: Timing[], origin: string): ResourceSummary {
  const by = new Map<Kind, KindSummary>();
  let count = 0;
  let bytes = 0;
  let undisclosed = 0;
  let lastEnd = 0;
  const hosts = new Set<string>();
  let foreign = 0;
  for (const e of entries) {
    const kind = kindOf(e.name, e.initiatorType);
    const k = by.get(kind) ?? { kind, count: 0, bytes: 0, undisclosed: 0, end: 0 };
    k.count += 1;
    k.bytes += e.transferSize;
    if (e.transferSize <= 0) k.undisclosed += 1;
    k.end = Math.max(k.end, e.responseEnd);
    by.set(kind, k);
    count += 1;
    bytes += e.transferSize;
    if (e.transferSize <= 0) undisclosed += 1;
    lastEnd = Math.max(lastEnd, e.responseEnd);
    let own = true;
    try {
      own = new URL(e.name).origin === origin;
    } catch {
      own = true;
    }
    if (!own) {
      foreign += 1;
      const h = hostOf(e.name);
      if (h) hosts.add(h);
    }
  }
  const order: Kind[] = ['font', 'script', 'style', 'image', 'other'];
  return {
    kinds: order.filter((k) => by.has(k)).map((k) => by.get(k) as KindSummary),
    count,
    bytes,
    undisclosed,
    lastEnd,
    thirdParty: { count: foreign, hosts: [...hosts].sort() },
  };
}

// --- the reading the page works from -------------------------------------------------

export interface Reading {
  status: 'pending' | 'ok' | 'missing';
  nav: Timing | null;
  spans: Span[];
  delivery: Delivery;
  connection: Connection;
  // The document came over https (so a TLS phase exists at all).
  secure: boolean;
  fcp: number | null;
  hydratedAt: number | null;
  resources: ResourceSummary | null;
  // The navigation entry describes another path: the visitor arrived here
  // by an in-site link, and the browser swapped the content in.
  foreignPath: string | null;
}

export const PENDING: Reading = {
  status: 'pending',
  nav: null,
  spans: [],
  delivery: 'unknown',
  connection: 'unknown',
  secure: true,
  fcp: null,
  hydratedAt: null,
  resources: null,
  foreignPath: null,
};

export function buildReading(
  nav: Timing | null,
  resources: Timing[],
  fcp: number | null,
  hydratedAt: number | null,
  here: { pathname: string; origin: string },
): Reading {
  if (!nav) return { ...PENDING, status: 'missing', hydratedAt, fcp };
  const spans = spansOf(nav);
  let navPath = here.pathname;
  try {
    navPath = new URL(nav.name).pathname;
  } catch {
    navPath = here.pathname;
  }
  const strip = (p: string) => p.replace(/\/+$/, '') || '/';
  return {
    status: 'ok',
    nav,
    spans,
    delivery: deliveryOf(nav),
    connection: connectionOf(spans, nav),
    secure: nav.name.startsWith('https:'),
    fcp,
    hydratedAt,
    resources: summarizeResources(resources, here.origin),
    foreignPath: strip(navPath) !== strip(here.pathname) ? navPath : null,
  };
}

// --- words ----------------------------------------------------------------------------

// The value shown in a waterfall row: a time, or why there is none.
export function rowValue(r: Reading, id: PhaseId): { text: string; muted: boolean } {
  if (r.status === 'pending') return { text: '...', muted: true };
  if (r.status === 'missing') return { text: 'n/a', muted: true };
  const span = spanOf(r.spans, id);
  const v = span ? span.end - span.start : 0;
  if (id === 'redirect' && v === 0) return { text: 'none', muted: true };
  if ((id === 'dns' || id === 'tcp' || id === 'tls') && v === 0) {
    if (r.delivery === 'cache') return { text: 'from cache', muted: true };
    if (id === 'tls' && !r.secure) return { text: 'none (http)', muted: true };
    if (r.connection === 'reused') return { text: 'reused', muted: true };
    if (r.connection === 'unknown') return { text: 'n/a', muted: true };
  }
  if (span?.pending) return { text: 'waiting', muted: true };
  return { text: fmtMs(v), muted: false };
}

// The value beside a section heading.
export function sectionValue(r: Reading, id: SectionId): string {
  if (r.status === 'pending') return '...';
  if (r.status === 'missing') return 'not available in this browser';
  const v = (p: PhaseId) => ms(r.spans, p);
  switch (id) {
    case 'dns':
    case 'tcp':
    case 'tls': {
      const n = v(id);
      if (n > 0) return fmtMs(n);
      if (r.delivery === 'cache') return 'from cache';
      if (id === 'tls' && !r.secure) return 'none';
      if (r.connection === 'reused') return 'reused';
      if (r.connection === 'unknown') return 'not available in this browser';
      return '0 ms';
    }
    case 'ttfb':
    case 'download':
      return fmtMs(v(id));
    case 'parse': {
      const parse = spanOf(r.spans, 'parse');
      const load = spanOf(r.spans, 'load');
      if (!parse || parse.pending) return 'still measuring';
      // From the last byte to the load event: parse, paint, fonts, scripts.
      return fmtMs(v('parse') + (load && !load.pending ? v('load') : 0));
    }
  }
}

// One sentence of the visitor's own numbers under a section.
export function sectionNote(r: Reading, id: SectionId): string {
  if (r.status !== 'ok' || !r.nav) return '';
  const v = (p: PhaseId) => ms(r.spans, p);
  const cached = r.delivery === 'cache';
  switch (id) {
    case 'dns':
      if (cached) return 'Today the page came from your cache, so no lookup happened.';
      if (v('dns') === 0 && r.connection === 'unknown') return 'This browser does not break the time down for you.';
      if (v('dns') === 0) return 'Your browser already knew the address, so this cost nothing today.';
      return `Your lookup took ${fmtMs(v('dns'))}.`;
    case 'tcp':
      if (cached) return 'No connection was needed today; the page came from your cache.';
      if (r.connection === 'reused') return 'The connection was already open, so this cost nothing today.';
      if (r.connection === 'unknown') return 'This browser does not break the time down for you.';
      if (v('tcp') === 0 && v('tls') > 0) return 'Your browser reported the handshake together with TLS, below.';
      if (v('tcp') === 0) return 'Your browser recorded no time for it: the connection was already open, or it was too quick to measure.';
      return `Your handshake took ${fmtMs(v('tcp'))}, which is about one round trip to the server.`;
    case 'tls': {
      const proto = protocolLabel(r.nav.nextHopProtocol);
      if (cached) return 'No handshake today; the page came from your cache.';
      if (!r.secure) return 'This copy came over plain http, so there was no TLS to set up.';
      if (r.connection === 'reused') return `The encrypted connection was already open. It speaks ${proto}.`;
      if (r.connection === 'unknown') return 'This browser does not break the time down for you.';
      if (v('tls') === 0) return `Your browser reported TLS inside the connect time above. The connection speaks ${proto}.`;
      return `Your TLS handshake took ${fmtMs(v('tls'))}, and the connection speaks ${proto}.`;
    }
    case 'ttfb':
      if (cached) return `Your first byte came ${fmtMs(v('ttfb'))} after the request, read from your own disk rather than a server.`;
      return `Your first byte arrived ${fmtMs(v('ttfb'))} after the request left.`;
    case 'download': {
      const n = r.nav;
      const sizes =
        n.encodedBodySize > 0
          ? ` The HTML was ${fmtBytes(n.encodedBodySize)} compressed and ${fmtBytes(n.decodedBodySize)} unpacked${
              n.transferSize > 0 ? `, ${fmtBytes(n.transferSize)} on the wire with headers` : ''
            }.`
          : '';
      if (cached) return `The rest took ${fmtMs(v('download'))} from your cache.${sizes}`;
      return `The rest took ${fmtMs(v('download'))}.${sizes}`;
    }
    case 'parse': {
      const parse = spanOf(r.spans, 'parse');
      const load = spanOf(r.spans, 'load');
      const parts: string[] = [];
      if (parse && !parse.pending && load && !load.pending) {
        parts.push(
          `from the last byte to the load event took ${fmtMs(parse.end - parse.start + (load.end - load.start))}: DOMContentLoaded ${fmtMs(parse.end - parse.start)} after the last byte, load at ${fmtMs(load.end)} from the start`,
        );
      } else if (parse && !parse.pending) {
        parts.push(`DOMContentLoaded fired ${fmtMs(parse.end - parse.start)} after the last byte`);
      }
      if (r.fcp !== null) parts.push(`first contentful paint at ${fmtMs(r.fcp)}`);
      if (r.hydratedAt !== null) parts.push(`this component first ran at ${fmtMs(r.hydratedAt)}`);
      if (parts.length === 0) return 'Still measuring; the load event has not fired yet.';
      const s = parts.join(', ');
      return s.charAt(0).toUpperCase() + s.slice(1) + '.';
    }
  }
}

// The sentence for the live region once the navigation is read.
export function describeNavigation(r: Reading): string {
  if (r.status !== 'ok' || !r.nav) return '';
  const v = (p: PhaseId) => fmtMs(ms(r.spans, p));
  const load = spanOf(r.spans, 'load');
  const total = load && !load.pending ? `Loaded in ${fmtMs(load.end)}` : `First byte at ${fmtMs(spanOf(r.spans, 'ttfb')?.end ?? 0)}`;
  const proto = protocolLabel(r.nav.nextHopProtocol);
  const head = `${total} over ${proto}, ${navTypeLabel(r.nav.type)}.`;
  if (r.delivery === 'cache') {
    return `${head} The HTML came from your browser's cache, so DNS and the handshakes did not happen; first byte ${v('ttfb')}, download ${v('download')}, parse ${v('parse')}.`;
  }
  if (r.connection === 'reused') {
    return `${head} The connection was already open, so DNS and the handshakes were skipped; first byte ${v('ttfb')}, download ${v('download')}, parse ${v('parse')}.`;
  }
  if (r.connection === 'unknown') {
    return `${head} This browser does not break the time down further.`;
  }
  const tail = r.delivery === 'revalidated' ? ' The server confirmed your cached copy was still current, so only headers came back.' : '';
  return `${head} DNS ${v('dns')}, TCP ${v('tcp')}, TLS ${v('tls')}, first byte ${v('ttfb')}, download ${v('download')}, parse ${v('parse')}.${tail}`;
}

// The sentence after "Measure again": what a fresh fetch of this page cost.
export function describeAgain(t: Timing | null): string {
  if (!t) return 'The fetch finished, but the browser did not record a timing entry for it, so there is nothing new to draw.';
  const spans = spansOf(t);
  const v = (p: PhaseId) => fmtMs(ms(spans, p));
  const total = fmtMs(t.duration ?? ms(spans, 'download') + (spanOf(spans, 'download')?.start ?? 0));
  const conn = connectionOf(spans, t);
  const bytes = t.transferSize > 0 ? `, ${fmtBytes(t.transferSize)} on the wire` : '';
  if (conn === 'unknown') return `Fetched this page again in ${total}${bytes}. This browser does not break the time down for fetches.`;
  if (conn === 'reused') {
    return `Fetched this page again in ${total}: the connection was already open, so DNS and the handshakes were skipped; first byte ${v('ttfb')}, download ${v('download')}${bytes}.`;
  }
  const dns = ms(spans, 'dns') > 0 ? `DNS ${v('dns')}` : 'the address was still cached';
  const tls = ms(spans, 'tls') > 0 ? `, TLS ${v('tls')}` : '';
  return `Fetched this page again in ${total} over a fresh connection: ${dns}, TCP ${v('tcp')}${tls}, first byte ${v('ttfb')}, download ${v('download')}${bytes}.`;
}

export function phaseLabel(id: PhaseId): string {
  return PHASES.find((p) => p.id === id)?.label ?? id;
}
