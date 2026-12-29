'use client';

// The handshake, drawn: a sequence diagram from the step model in
// content.ts, client on the left, server on the right, time down the page,
// every arrow labelled with its name and the moment it lands. One round
// trip sets every number; it is the visitor's own measured one when the
// browser can measure it, or the slider's. The server render shows the
// default 40 ms drawing; everything measured fills in after mount.

import { useEffect, useId, useState } from 'react';
import { useLatency, REGION_IDS, type RegionId } from '@/components/Site/visitor';
import { useWidth } from '@/components/Play/hooks';
import shared from '@/components/Learn/learn.module.css';
import play from '@/components/Play/play.module.css';
import styles from './explainer.module.css';
import {
  DEFAULT_PROTOCOL,
  DEFAULT_RTT,
  MS_MAX,
  MS_MIN,
  SLIDER_STEPS,
  SWITCH_PROTOCOLS,
  firstByteRtt,
  fmtMs,
  lastRtt,
  msToSlider,
  nudge,
  rttWord,
  sequence,
  sliderToMs,
  type Message,
  type ProtocolId,
} from './content';

const CITY: Record<RegionId, string> = {
  'eu-north-1': 'Stockholm',
  'eu-west-1': 'Dublin',
  'eu-central-1': 'Frankfurt',
};

// --- what the browser recorded for this page -------------------------------------------

interface NavReading {
  status: 'pending' | 'missing' | 'ok';
  dns: number;
  tcp: number;
  tls: number;
  connect: number;
  request: number;
  secure: boolean;
  protocol: string;
  // The HTML came from the browser's own cache: no network at all.
  cached: boolean;
  // A connection that was already open: no lookup, no handshakes.
  reused: boolean;
  // The browser reports the total but hides the breakdown.
  hidden: boolean;
  // The entry describes another path: the visitor arrived by an in-site link.
  foreignPath: string | null;
}

const PENDING: NavReading = {
  status: 'pending',
  dns: 0,
  tcp: 0,
  tls: 0,
  connect: 0,
  request: 0,
  secure: true,
  protocol: '',
  cached: false,
  reused: false,
  hidden: false,
  foreignPath: null,
};

type NavEntry = PerformanceNavigationTiming & { deliveryType?: string };

// Navigation Timing Level 2: connectEnd is after TLS when there was TLS, so
// TCP alone runs to secureConnectionStart and TLS from there to connectEnd.
function readNavigation(): NavReading {
  try {
    const e = performance.getEntriesByType('navigation')[0] as NavEntry | undefined;
    if (!e) return { ...PENDING, status: 'missing' };
    const span = (a: number, b: number) => (a > 0 && b > 0 ? Math.max(0, b - a) : 0);
    const secure = e.secureConnectionStart > 0;
    const dns = span(e.domainLookupStart, e.domainLookupEnd);
    const connect = span(e.connectStart, e.connectEnd);
    const tls = secure ? span(e.secureConnectionStart, e.connectEnd) : 0;
    const tcp = secure ? span(e.connectStart, e.secureConnectionStart) : connect;
    const request = span(e.requestStart, e.responseStart);
    const cached = e.deliveryType === 'cache' || (e.transferSize === 0 && e.encodedBodySize > 0);
    const noHandshake = dns + connect === 0;
    let path: string | null = null;
    try {
      const nav = new URL(e.name).pathname.replace(/\/+$/, '') || '/';
      const here = location.pathname.replace(/\/+$/, '') || '/';
      path = nav !== here ? new URL(e.name).pathname : null;
    } catch {
      path = null;
    }
    return {
      status: 'ok',
      dns,
      tcp,
      tls,
      connect,
      request,
      secure: e.name.startsWith('https:'),
      protocol: e.nextHopProtocol,
      cached,
      reused: !cached && noHandshake && e.requestStart > 0,
      hidden: !cached && noHandshake && e.requestStart === 0,
      foreignPath: path,
    };
  } catch {
    return { ...PENDING, status: 'missing' };
  }
}

function protocolName(p: string): string {
  if (!p) return 'an undisclosed protocol';
  if (p === 'h2') return 'HTTP/2';
  if (p.startsWith('h3')) return 'HTTP/3';
  if (p === 'http/1.1') return 'HTTP/1.1';
  return p;
}

// --- fitting a label on an arrow -----------------------------------------------------------

function estWidth(s: string, px: number): number {
  return s.length * px * 0.56;
}

// Consecutive arrows zigzag, so the room above an arrow is nil where it
// leaves and two half steps where it lands. A label sits above its arrow
// with its end at the arrowhead, and may be as wide as the wedge allows
// for its height: the full label where it fits, the short one where it
// does not, the short one cut in two at the comma nearest its middle where
// even that is too long.
const HEAD_GAP = 14;

function fitLabel(m: Message, L: number, half: number, px: number, lineH: number, compact: boolean): string[] {
  const cap = (height: number) => L * (1 - (height + 5) / (2 * half)) - HEAD_GAP;
  const one = cap(px);
  const two = cap(px + lineH);
  const full = compact ? (m.short ?? m.label) : m.label;
  if (estWidth(full, px) <= one) return [full];
  const alt = m.short ?? m.label;
  if (estWidth(alt, px) <= one) return [alt];
  const mid = alt.length / 2;
  const commas: number[] = [];
  for (let i = alt.indexOf(', '); i >= 0; i = alt.indexOf(', ', i + 1)) commas.push(i);
  if (commas.length === 0) return [alt];
  const cut = commas.reduce((a, b) => (Math.abs(b - mid) < Math.abs(a - mid) ? b : a));
  const lines = [alt.slice(0, cut + 1), alt.slice(cut + 2)];
  return lines.every((l) => estWidth(l, px) <= two) ? lines : [alt];
}

const DNS_QUERY: Message = { id: 'dns-q', from: 'client', label: 'DNS query: the name', sent: 0, at: 0.5 };
const DNS_ANSWER: Message = {
  id: 'dns-a',
  from: 'server',
  label: 'answer: an address, with a time to live',
  short: 'answer: the address',
  sent: 0.5,
  at: 1,
};

// --- the component ---------------------------------------------------------------------------

export default function Explainer() {
  // Only word characters, so the id is safe inside url(#...) for the arrowheads.
  const uid = useId().replace(/[^\w-]/g, '');
  const [protocolId, setProtocolId] = useState<ProtocolId>(DEFAULT_PROTOCOL);
  const [manual, setManual] = useState<number | null>(null);
  const [nav, setNav] = useState<NavReading>(PENDING);
  const { pings } = useLatency();
  const [ref, width] = useWidth<HTMLDivElement>();

  useEffect(() => {
    setNav(readNavigation());
    // responseStart is there at once; a second read catches a browser that
    // fills the entry in late.
    const t = window.setTimeout(() => setNav(readNavigation()), 1500);
    return () => window.clearTimeout(t);
  }, []);

  // The nearest region, by the smallest measured round trip.
  let measured: { region: RegionId; ms: number } | null = null;
  for (const r of REGION_IDS) {
    const p = pings[r];
    if (p.status === 'ok' && p.ms !== null && (measured === null || p.ms < measured.ms)) measured = { region: r, ms: p.ms };
  }
  const measuring = REGION_IDS.some((r) => pings[r].status === 'idle' || pings[r].status === 'measuring');
  const blocked = measured === null && !measuring;

  const rtt = manual ?? (measured ? Math.min(MS_MAX, Math.max(MS_MIN, measured.ms)) : DEFAULT_RTT);
  const live = manual === null && measured !== null;

  const seq = sequence(protocolId);
  const fbRtt = firstByteRtt(seq);
  const fbMs = fbRtt * rtt;
  const firstByte = seq.messages.find((m) => m.firstByte) as Message;

  // --- geometry: follows the measured column; 560 wide before mount ----------
  const W = width > 0 ? Math.round(width) : 560;
  const compact = W <= 479;
  const col = compact ? 50 : 68;
  const xC = col;
  const xS = W - col;
  const L = xS - xC;
  const half = 36;
  const headY = 14;
  const dnsY0 = 32;
  const dnsStep = compact ? 22 : 24;
  const dnsEnd = dnsY0 + 2 * dnsStep;
  const ruleY = dnsEnd + 16;
  const serverHeadY = ruleY + 22;
  const y0 = serverHeadY + 18;
  const yOf = (t: number) => y0 + t * 2 * half;
  const H = Math.round(yOf(lastRtt(seq)) + 28);
  const labelPx = compact ? 10.5 : 12;
  const lineH = compact ? 11 : 13;
  const phasePx = compact ? 9.5 : 11;
  const phaseLineH = compact ? 11 : 13;
  const edge = compact ? 8 : 9;

  const sideX = (s: 'client' | 'server') => (s === 'client' ? xC : xS);
  const other = (s: 'client' | 'server') => (s === 'client' ? 'server' : 'client');

  const dnsMeasured = nav.status === 'ok' && !nav.cached && nav.dns > 0;

  // --- words -------------------------------------------------------------------
  const rttMeta = live
    ? `measured from this browser to ${CITY[(measured as { region: RegionId }).region]}, the nearest of three AWS regions`
    : manual !== null
      ? measured
        ? `set with the slider; your measured round trip to ${CITY[measured.region]} is ${fmtMs(measured.ms)}`
        : 'set with the slider'
      : measuring
        ? 'the default, while this browser measures its own'
        : blocked
          ? 'the default; this browser could not measure its own round trip'
          : 'the default';

  const pageValue = (() => {
    if (nav.status === 'pending') return { text: '...', quiet: true };
    if (nav.status === 'missing') return { text: 'not available', quiet: true };
    if (nav.cached) return { text: 'from your cache', quiet: true };
    if (nav.reused) return { text: 'reused connection', quiet: true };
    if (nav.hidden) return { text: 'not broken down', quiet: true };
    return { text: '', quiet: false };
  })();

  const pageMeta = (() => {
    if (nav.status === 'pending') return 'reading Navigation Timing';
    if (nav.status === 'missing') return 'this browser did not expose Navigation Timing for this page';
    const proto = protocolName(nav.protocol);
    const where = nav.foreignPath ? ` These numbers belong to the page you first opened, ${nav.foreignPath}; the browser swapped this one in.` : '';
    if (nav.cached) return `The HTML came from your browser's own cache, so there was no lookup, no handshake and no request.${where}`;
    if (nav.reused) return `The connection was already open, so no lookup and no handshake happened for this load; only the request, over ${proto}.${where}`;
    if (nav.hidden) return `This browser reports the whole but hides the parts.${where}`;
    if (!nav.secure) return `This copy came over plain http, so there was no TLS to set up.${where}`;
    return `Navigation Timing, over ${proto}. TCP is about one round trip to the server that sent this page.${where}`;
  })();

  const ariaLabel = `Sequence diagram of ${seq.protocol.label}: ${rttWord(seq.protocol.rtts)} to the first byte, ${fmtMs(fbMs)} at a round trip of ${fmtMs(rtt)}, after the DNS lookup.`;

  const setRtt = (ms: number) => setManual(ms);

  return (
    <div className={styles.explainer}>
      <figure className={`${shared.figure} ${styles.figure}`}>
        <fieldset className={styles.switch} data-testid="protocol-switch">
          <legend className={styles.legend}>Protocol</legend>
          <div className={styles.options}>
            {SWITCH_PROTOCOLS.map((p) => (
              <label key={p.id} className={styles.option} data-on={p.id === protocolId}>
                <input
                  type="radio"
                  name={`${uid}-protocol`}
                  value={p.id}
                  checked={p.id === protocolId}
                  onChange={() => setProtocolId(p.id)}
                  className={styles.radio}
                />
                <span className={styles.optionName}>{p.label}</span>
                <span className={styles.optionCost}>{rttWord(p.rtts)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className={styles.control}>
          <div className={styles.controlLabel}>
            <label htmlFor={`${uid}-rtt`}>One round trip</label>
            <output htmlFor={`${uid}-rtt`} className={`${styles.controlValue} ${live ? styles.live : ''}`} data-testid="rtt-value">
              {fmtMs(rtt)}
            </output>
          </div>
          <input
            id={`${uid}-rtt`}
            type="range"
            className={styles.range}
            min={0}
            max={SLIDER_STEPS}
            step={1}
            value={msToSlider(rtt)}
            onChange={(e) => setRtt(sliderToMs(Number(e.target.value)))}
            onKeyDown={(e) => {
              // A native arrow step is a slider position, which below about
              // 25 ms rounds away to nothing. Nudge on the log scale instead.
              if (e.metaKey || e.ctrlKey || e.altKey) return;
              const dir = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
              if (dir === 0) return;
              setRtt(nudge(rtt, dir as 1 | -1));
              e.preventDefault();
            }}
            aria-valuemin={MS_MIN}
            aria-valuemax={MS_MAX}
            aria-valuenow={rtt}
            aria-valuetext={`${fmtMs(rtt)}, ${rttMeta}`}
            data-testid="rtt-slider"
          />
          <div className={styles.controlMeta}>
            <span data-testid="rtt-meta">{rttMeta}</span>
            {manual !== null && measured ? (
              <button type="button" className={styles.linkBtn} onClick={() => setManual(null)}>
                Back to my measurement
              </button>
            ) : null}
          </div>
        </div>

        <div ref={ref} className={styles.drawing}>
          <svg
            className={`${styles.svg} ${compact ? styles.compact : ''}`}
            width={W}
            height={H}
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={ariaLabel}
            data-testid="handshake-svg"
            data-protocol={protocolId}
            data-rtt={rtt}
          >
            <defs>
              <marker id={`${uid}-arrow`} markerWidth="8" markerHeight="8" refX="7.5" refY="4" orient="auto" markerUnits="userSpaceOnUse">
                <path d="M0,0.5 L8,4 L0,7.5 z" className={styles.head} />
              </marker>
              <marker id={`${uid}-arrow-quiet`} markerWidth="8" markerHeight="8" refX="7.5" refY="4" orient="auto" markerUnits="userSpaceOnUse">
                <path d="M0,0.5 L8,4 L0,7.5 z" className={styles.headQuiet} />
              </marker>
            </defs>

            {/* headers and lifelines */}
            <text x={xC} y={headY} textAnchor="middle" className={styles.party}>
              Client
            </text>
            <text x={xS} y={headY} textAnchor="middle" className={styles.party}>
              Resolver
            </text>
            <text x={xS} y={serverHeadY} textAnchor="middle" className={styles.party}>
              Server
            </text>
            <line x1={xC} x2={xC} y1={headY + 8} y2={H - 6} className={styles.lifeline} />
            <line x1={xS} x2={xS} y1={headY + 8} y2={dnsEnd + 8} className={`${styles.lifeline} ${styles.lifelineDashed}`} />
            <line x1={xS} x2={xS} y1={serverHeadY + 8} y2={H - 6} className={styles.lifeline} />
            <line x1={0} x2={W} y1={ruleY} y2={ruleY} className={styles.rule} />

            {/* DNS: one round trip to the resolver, drawn short and not to the scale below */}
            <g className={styles.dns}>
              <Arrow x1={xC} y1={dnsY0} x2={xS} y2={dnsY0 + dnsStep} marker={`${uid}-arrow`} lines={fitLabel(DNS_QUERY, L, dnsStep, labelPx, lineH, compact)} px={labelPx} lineH={lineH} />
              <Arrow x1={xS} y1={dnsY0 + dnsStep} x2={xC} y2={dnsEnd} marker={`${uid}-arrow`} lines={fitLabel(DNS_ANSWER, L, dnsStep, labelPx, lineH, compact)} px={labelPx} lineH={lineH} />
              {dnsMeasured ? (
                <text x={xC - edge} y={dnsEnd + 4} textAnchor="end" className={`${styles.time} ${styles.timeLive}`} data-testid="dns-time">
                  {fmtMs(nav.dns)}
                </text>
              ) : nav.status === 'ok' && !nav.cached && !nav.hidden && !nav.reused ? (
                <text x={xC - edge} y={dnsEnd + 4} textAnchor="end" className={`${styles.time} ${styles.timeQuiet}`} data-testid="dns-time">
                  cached
                </text>
              ) : null}
            </g>

            {/* the phases: a tint between the lifelines, a bracket and a label in the left column */}
            <g key={`phases-${protocolId}`} className={styles.appear}>
              {seq.phases.map((p, i) => {
                const yA = yOf(p.from);
                const yB = yOf(p.to);
                const lines = [...p.lines, `${p.to - p.from} RTT`];
                const block = lines.length * phaseLineH;
                const yMid = yA + half;
                const yText = yMid - block / 2 + phaseLineH - 3;
                return (
                  <g key={p.id} data-phase={p.id}>
                    {i % 2 === 1 ? <rect x={xC} y={yA} width={L} height={yB - yA} className={styles.band} /> : null}
                    <path d={`M9,${yA + 3} h-4 v${yB - yA - 6} h4`} className={styles.bracket} />
                    {lines.map((s, k) => (
                      <text key={k} x={10} y={yText + k * phaseLineH} className={k === lines.length - 1 ? styles.phaseRtt : styles.phase} style={{ fontSize: phasePx }}>
                        {s}
                      </text>
                    ))}
                  </g>
                );
              })}
            </g>

            {/* the start */}
            <text x={xC - edge} y={yOf(0) + 4} textAnchor="end" className={`${styles.time} ${styles.timeQuiet}`}>
              0
            </text>

            {/* the first byte */}
            <line x1={xC} x2={xS} y1={yOf(firstByte.at)} y2={yOf(firstByte.at)} className={styles.firstByte} />

            {/* the messages */}
            <g key={`messages-${protocolId}`} className={styles.appear}>
              {seq.messages.map((m) => {
                const to = other(m.from);
                const x1 = sideX(m.from);
                const x2 = sideX(to);
                const y1 = yOf(m.sent);
                const y2 = yOf(m.at);
                const lines = fitLabel(m, L, half, labelPx, lineH, compact);
                const atClient = to === 'client';
                const tx = atClient ? xC - edge : xS + edge;
                const anchor = atClient ? 'end' : 'start';
                const timeClass = `${styles.time} ${m.after ? styles.timeQuiet : live ? styles.timeLive : ''}`;
                return (
                  <g key={m.id} data-message={m.id} className={m.after ? styles.quiet : undefined}>
                    <Arrow x1={x1} y1={y1} x2={x2} y2={y2} marker={m.after ? `${uid}-arrow-quiet` : `${uid}-arrow`} lines={lines} px={labelPx} lineH={lineH} />
                    {m.firstByte ? (
                      <>
                        {/* The word goes where there is room: above the time on a wide screen, in the
                            free slot across from it on a phone (the server has nothing at a whole RTT). */}
                        {compact ? (
                          <>
                            <text x={xS + edge} y={y2 - 1} className={styles.firstByteWord}>
                              first
                            </text>
                            <text x={xS + edge} y={y2 + 9} className={styles.firstByteWord}>
                              byte
                            </text>
                          </>
                        ) : (
                          <text x={tx} y={y2 - 7} textAnchor={anchor} className={styles.firstByteWord}>
                            first byte
                          </text>
                        )}
                        <text x={tx} y={y2 + 5} textAnchor={anchor} className={`${timeClass} ${styles.timeStrong}`} data-arrival={m.id}>
                          {fmtMs(m.at * rtt)}
                        </text>
                      </>
                    ) : (
                      <text x={tx} y={y2 + 4} textAnchor={anchor} className={timeClass} data-arrival={m.id}>
                        {fmtMs(m.at * rtt)}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          </svg>
        </div>

        <ul className={styles.readouts} aria-live="polite" aria-atomic data-testid="readouts">
          <li>
            <span className={styles.cellLabel}>One round trip</span>
            <span className={`${styles.cellValue} ${live ? styles.live : ''}`} data-readout="rtt">
              {fmtMs(rtt)}
            </span>
            <span className={styles.cellMeta}>{rttMeta}</span>
          </li>
          <li>
            <span className={styles.cellLabel}>Time to first byte</span>
            <span className={`${styles.cellValue} ${live ? styles.live : ''}`} data-readout="ttfb">
              {fmtMs(fbMs)}
            </span>
            <span className={styles.cellMeta}>
              {rttWord(seq.protocol.rtts)} plus the lookup, {seq.protocol.short}
            </span>
          </li>
          <li>
            <span className={styles.cellLabel}>This page, as your browser measured it</span>
            {pageValue.text ? (
              <span className={`${styles.cellValue} ${pageValue.quiet ? styles.cellQuiet : ''}`} data-readout="page">
                {pageValue.text}
              </span>
            ) : (
              <span className={styles.cellValue} data-readout="page">
                <span className={styles.part}>
                  <span className={styles.partLabel}>TCP</span> <span className={styles.live}>{fmtMs(nav.tcp)}</span>
                </span>
                <span className={styles.part}>
                  <span className={styles.partLabel}>TLS</span>{' '}
                  <span className={nav.secure ? styles.live : styles.cellQuiet}>{nav.secure ? fmtMs(nav.tls) : 'none'}</span>
                </span>
                <span className={styles.part}>
                  <span className={styles.partLabel}>request</span> <span className={styles.live}>{fmtMs(nav.request)}</span>
                </span>
              </span>
            )}
            <span className={styles.cellMeta}>{pageMeta}</span>
          </li>
        </ul>

        <p className={styles.note} data-testid="protocol-note">
          {seq.protocol.note}
        </p>

        <figcaption className={shared.figureCaption}>
          Time runs down the page; a message sent at one side lands on the other half a round trip later, and the time
          beside each arrival is cumulative. The lookup at the top is a round trip to your resolver, not to the server,
          so it is drawn short and outside the scale; the number beside it, where there is one, is what your browser
          measured for this page. Times in the signal colour are drawn from your own measured round trip.
        </figcaption>
      </figure>

      {blocked ? (
        <p className={styles.quiet} data-testid="blocked-note">
          This browser could not measure its round trip to any of the three regions, so the drawing uses the slider
          only. A content blocker or a strict privacy mode usually does this.
        </p>
      ) : null}
      <noscript>
        <p className={`${styles.quiet} ${play.srOnly}`}>The live numbers need this page&apos;s script; the drawing above is the 40 ms case.</p>
      </noscript>
    </div>
  );
}

// One arrow with its label laid along it, above the line, one or two
// lines, ending just short of the arrowhead.
function Arrow({
  x1,
  y1,
  x2,
  y2,
  marker,
  lines,
  px,
  lineH,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  marker: string;
  lines: string[];
  px: number;
  lineH: number;
}) {
  // Read left to right whichever way the arrow points, so the text is never upside down.
  const leftFirst = x1 <= x2;
  const lx = leftFirst ? x1 : x2;
  const ly = leftFirst ? y1 : y2;
  const rx = leftFirst ? x2 : x1;
  const ry = leftFirst ? y2 : y1;
  const angle = (Math.atan2(ry - ly, rx - lx) * 180) / Math.PI;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const len = Math.hypot(x2 - x1, y2 - y1);
  // In the rotated frame x runs left to right along the arrow; the head is
  // at +len/2 when the arrow points right, at -len/2 when it points left.
  const pointsRight = x2 > x1;
  const tx = pointsRight ? len / 2 - HEAD_GAP : -len / 2 + HEAD_GAP;
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} className={styles.arrow} markerEnd={`url(#${marker})`} />
      <text transform={`translate(${mx} ${my}) rotate(${angle.toFixed(2)})`} textAnchor={pointsRight ? 'end' : 'start'} className={styles.label} style={{ fontSize: px }}>
        {lines.map((s, i) => (
          <tspan key={i} x={tx} y={-5 - (lines.length - 1 - i) * lineH}>
            {s}
          </tspan>
        ))}
      </text>
    </g>
  );
}
