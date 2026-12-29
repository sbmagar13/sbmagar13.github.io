// =============================================================================
// The handshake, as data. Every message between the browser and the server
// before the first byte of an HTTPS response, for five ways of doing it,
// with its times in round trips: a message sent at t arrives at t + 0.5.
// The Explainer multiplies by one round trip in milliseconds and draws.
//
// No imports, so node can load this file on its own and check the model.
//
// Sources: RFC 9293 section 3.5 (the TCP three-way handshake), RFC 8446
// section 2 (the TLS 1.3 handshake, resumption and 0-RTT) and section 8
// (replay), RFC 5246 section 7.3 (the TLS 1.2 handshake), RFC 7918 (False
// Start), RFC 9000 section 7 and RFC 9001 (the QUIC handshake carrying TLS
// 1.3), RFC 9114 (HTTP/3).
// =============================================================================

export type ProtocolId = 'h1-tls12' | 'h2-tls13' | 'tls13-0rtt' | 'h3' | 'h3-0rtt';
export type Side = 'client' | 'server';

export interface Protocol {
  id: ProtocolId;
  // The name on the switch and in the table.
  label: string;
  // A shorter one for narrow screens.
  short: string;
  // Round trips from the first packet to the first byte of the response.
  rtts: number;
  // One of the four options on the switch. The fifth variant, QUIC with
  // 0-RTT, lives in the table and the HTTP/3 note.
  inSwitch: boolean;
  // The sentence or two under the diagram when this one is selected.
  note: string;
}

export interface Message {
  id: string;
  from: Side;
  // What the arrow says, and a shorter form for narrow screens.
  label: string;
  short?: string;
  // In round trips: when it leaves and when it arrives.
  sent: number;
  at: number;
  // The first byte of the response is on this one.
  firstByte?: boolean;
  // Sent after the first byte has already arrived; drawn quiet.
  after?: boolean;
}

export interface Phase {
  id: string;
  // Label lines for the narrow column beside the diagram, seven characters
  // or fewer each so they fit at phone width.
  lines: string[];
  // In round trips.
  from: number;
  to: number;
}

export interface Sequence {
  protocol: Protocol;
  messages: Message[];
  phases: Phase[];
}

export const PROTOCOLS: Protocol[] = [
  {
    id: 'h1-tls12',
    label: 'HTTP/1.1 over TLS 1.2',
    short: 'HTTP/1.1, TLS 1.2',
    rtts: 4,
    inSwitch: true,
    note:
      'TLS 1.2 needs two round trips before the client may send application data: the key exchange cannot start until the server has spoken, and the Finished messages come a flight later (RFC 5246, section 7.3). Browsers used to trim one with False Start (RFC 7918) for forward-secret cipher suites; TLS 1.3 made the trick unnecessary. One for TCP, two for TLS, one for the request: four.',
  },
  {
    id: 'h2-tls13',
    label: 'HTTP/2 over TLS 1.3',
    short: 'HTTP/2, TLS 1.3',
    rtts: 3,
    inSwitch: true,
    note:
      'TLS 1.3 puts the client’s half of the key exchange in the ClientHello, so the server answers with its half, its certificate and Finished in one flight, and the client sends its own Finished with the request right behind it (RFC 8446, section 2). One round trip for TCP, one for TLS, one for the request: three. This is the common case for a first visit today.',
  },
  {
    id: 'tls13-0rtt',
    label: 'TLS 1.3, resumed with 0-RTT',
    short: 'TLS 1.3, 0-RTT',
    rtts: 2,
    inSwitch: true,
    note:
      'On a return visit the client resumes with a pre-shared key from last time and puts the request in the same flight as the ClientHello, as early data; the server can answer it right after its own Finished, before the client’s (RFC 8446, section 2.3). Section 8 is blunt about the price: 0-RTT data is not forward secret and can be replayed by anyone who captured it, so only requests that are safe to repeat belong in it. TCP still costs its round trip: two.',
  },
  {
    id: 'h3',
    label: 'HTTP/3 over QUIC',
    short: 'HTTP/3, QUIC',
    rtts: 2,
    inSwitch: true,
    note:
      'QUIC carries the TLS 1.3 handshake inside its own, so transport and encryption are set up together in one round trip and there is no SYN exchange to pay for first (RFC 9000, section 7; RFC 9001). HTTP/3 runs on top (RFC 9114). One round trip for the handshake, one for the request: two. Resumed with 0-RTT, the request rides in the very first packet and the first byte can be back one round trip after it left.',
  },
  {
    id: 'h3-0rtt',
    label: 'HTTP/3 over QUIC, resumed with 0-RTT',
    short: 'HTTP/3, 0-RTT',
    rtts: 1,
    inSwitch: false,
    note: '',
  },
];

export function protocol(id: ProtocolId): Protocol {
  const p = PROTOCOLS.find((x) => x.id === id);
  if (!p) throw new Error(`unknown protocol ${id}`);
  return p;
}

export const SWITCH_PROTOCOLS: Protocol[] = PROTOCOLS.filter((p) => p.inSwitch);

export const DEFAULT_PROTOCOL: ProtocolId = 'h2-tls13';

// --- the messages --------------------------------------------------------------------

const HALF = 0.5;

function msg(from: Side, sent: number, id: string, label: string, short?: string, flags: Partial<Message> = {}): Message {
  return { id, from, label, short, sent, at: sent + HALF, ...flags };
}

const TCP: Message[] = [msg('client', 0, 'syn', 'SYN'), msg('server', 0.5, 'synack', 'SYN-ACK')];

// The ACK that completes the TCP handshake goes out with the first data, so
// the third leg costs no round trip of its own.
const SEQUENCES: Record<ProtocolId, Omit<Sequence, 'protocol'>> = {
  'h1-tls12': {
    messages: [
      ...TCP,
      msg('client', 1, 'hello', 'ACK, ClientHello'),
      msg('server', 1.5, 'shello', 'ServerHello, Certificate, ServerKeyExchange, ServerHelloDone', 'ServerHello, cert, KeyExchange, Done'),
      msg('client', 2, 'ckx', 'ClientKeyExchange, ChangeCipherSpec, Finished', 'ClientKeyExchange, CCS, Finished'),
      msg('server', 2.5, 'sfin', 'ChangeCipherSpec, Finished'),
      msg('client', 3, 'get', 'GET /'),
      msg('server', 3.5, 'resp', 'HTTP/1.1 200, the first byte', '200, first byte', { firstByte: true }),
    ],
    phases: [
      { id: 'tcp', lines: ['TCP'], from: 0, to: 1 },
      { id: 'tls', lines: ['TLS 1.2'], from: 1, to: 3 },
      { id: 'req', lines: ['request'], from: 3, to: 4 },
    ],
  },
  'h2-tls13': {
    messages: [
      ...TCP,
      msg('client', 1, 'hello', 'ACK, ClientHello'),
      msg('server', 1.5, 'shello', 'ServerHello, certificate, Finished', 'ServerHello, cert, Finished'),
      msg('client', 2, 'fin', 'Finished, GET /'),
      msg('server', 2.5, 'resp', 'HTTP/2 200, the first byte', '200, first byte', { firstByte: true }),
    ],
    phases: [
      { id: 'tcp', lines: ['TCP'], from: 0, to: 1 },
      { id: 'tls', lines: ['TLS 1.3'], from: 1, to: 2 },
      { id: 'req', lines: ['request'], from: 2, to: 3 },
    ],
  },
  'tls13-0rtt': {
    messages: [
      ...TCP,
      msg('client', 1, 'hello', 'ACK, ClientHello with PSK, early data: GET /', 'ACK, ClientHello, 0-RTT GET /'),
      msg('server', 1.5, 'resp', 'ServerHello, Finished, HTTP/2 200, the first byte', 'ServerHello, Finished, 200', { firstByte: true }),
      msg('client', 2, 'fin', 'EndOfEarlyData, Finished', undefined, { after: true }),
    ],
    phases: [
      { id: 'tcp', lines: ['TCP'], from: 0, to: 1 },
      { id: 'tlsreq', lines: ['TLS 1.3', 'and', 'request'], from: 1, to: 2 },
    ],
  },
  h3: {
    messages: [
      msg('client', 0, 'hello', 'Initial: ClientHello', 'ClientHello'),
      msg('server', 0.5, 'shello', 'Initial and Handshake: ServerHello, certificate, Finished', 'ServerHello, cert, Finished'),
      msg('client', 1, 'fin', 'Handshake: Finished, then GET /', 'Finished, GET /'),
      msg('server', 1.5, 'resp', 'HTTP/3 200, the first byte', '200, first byte', { firstByte: true }),
    ],
    phases: [
      { id: 'quic', lines: ['QUIC +', 'TLS 1.3'], from: 0, to: 1 },
      { id: 'req', lines: ['request'], from: 1, to: 2 },
    ],
  },
  'h3-0rtt': {
    messages: [
      msg('client', 0, 'hello', 'Initial: ClientHello with PSK, 0-RTT: GET /', 'ClientHello, 0-RTT GET /'),
      msg('server', 0.5, 'resp', 'ServerHello, Finished, HTTP/3 200, the first byte', 'ServerHello, Finished, 200', { firstByte: true }),
      msg('client', 1, 'fin', 'Handshake: Finished', 'Finished', { after: true }),
    ],
    phases: [{ id: 'all', lines: ['QUIC,', 'TLS and', 'request'], from: 0, to: 1 }],
  },
};

export function sequence(id: ProtocolId): Sequence {
  return { protocol: protocol(id), ...SEQUENCES[id] };
}

// The round trip at which the first byte arrives.
export function firstByteRtt(seq: Sequence): number {
  const m = seq.messages.find((x) => x.firstByte);
  return m ? m.at : NaN;
}

// Time to first byte in milliseconds for one round trip of `rtt` ms, DNS
// not included. The Ping game's firstByteMs is this with the TLS 1.3 row.
export function firstByteMs(id: ProtocolId, rtt: number): number {
  return firstByteRtt(sequence(id)) * rtt;
}

// The last arrival, for the height of the drawing.
export function lastRtt(seq: Sequence): number {
  return seq.messages.reduce((m, x) => Math.max(m, x.at), 0);
}

// --- the slider, a log scale from 1 ms to 400 ms like the Ping game's ----------------

export const MS_MIN = 1;
export const MS_MAX = 400;
export const SLIDER_STEPS = 300;
export const DEFAULT_RTT = 40;

// Whole milliseconds, one decimal under 10 ms.
export function roundMs(ms: number): number {
  const c = Math.min(MS_MAX, Math.max(MS_MIN, ms));
  return c < 10 ? Math.round(c * 10) / 10 : Math.round(c);
}

export function msToSlider(ms: number): number {
  const c = Math.min(MS_MAX, Math.max(MS_MIN, ms));
  return Math.round((SLIDER_STEPS * Math.log(c / MS_MIN)) / Math.log(MS_MAX / MS_MIN));
}

export function sliderToMs(v: number): number {
  const t = Math.min(SLIDER_STEPS, Math.max(0, v)) / SLIDER_STEPS;
  return roundMs(MS_MIN * Math.pow(MS_MAX / MS_MIN, t));
}

// One arrow press: a slider step, about 2 percent, or the smallest unit
// where a step rounds away to nothing.
export function nudge(ms: number, dir: 1 | -1): number {
  const next = sliderToMs(msToSlider(ms) + dir);
  if (next !== ms) return next;
  const step = ms < 10 || (ms === 10 && dir < 0) ? 0.1 : 1;
  return roundMs(ms + dir * step);
}

// --- formatting ------------------------------------------------------------------------

// "0.5 ms", "20 ms", "120 ms", "1.6 s".
export function fmtMs(v: number): string {
  if (!Number.isFinite(v)) return '';
  if (v === 0) return '0 ms';
  if (v < 10) return `${(Math.round(v * 10) / 10).toString()} ms`;
  if (v < 1000) return `${Math.round(v)} ms`;
  const s = (v / 1000).toFixed(2).replace(/\.?0+$/, '');
  return `${s} s`;
}

export function rttWord(n: number): string {
  const words = ['no', 'one', 'two', 'three', 'four'];
  return `${words[n] ?? n} round trip${n === 1 ? '' : 's'}`;
}
