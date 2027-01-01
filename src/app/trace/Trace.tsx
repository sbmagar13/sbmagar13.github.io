'use client';

// /trace: the path this page took to the visitor, read back from the
// browser's own Navigation Timing entry and from one extra HEAD request for
// the same URL. Fastly names the cache node that answered and says whether
// it had a copy; GitHub names its own edge region behind it. The only
// durations shown are the ones measured: the first byte wait of this page
// load, the time the edge spent on the re-fetch, and the round trip of that
// re-fetch. Everything else is said in words. The server renders stable
// placeholders and the browser fills them in after mount.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from '@/components/Site/Link';
import { WORLD_LAND_PATH } from '@/data/world-land';
import {
  distanceKm,
  frame,
  greatCircle,
  pathFrom,
  percentIn,
  project,
  type LatLon,
  type ViewBox,
} from '@/components/Atlas/geo';
import { useVisitor } from '@/components/Site/visitor';
import { unlockDiscovery } from '@/lib/discoveries';
import {
  fmtAge,
  fmtBytes,
  fmtKm,
  fmtMs,
  lightMs,
  niceMax,
  originSentence,
  parseEdge,
  protocolLabel,
  type Edge,
} from '@/lib/trace';
import styles from './trace.module.css';

// --- the browser's own record of this page load --------------------------------

type WorkerState = 'none' | 'bypassed' | 'handled';

interface NavFacts {
  // responseStart minus requestStart: the wait for the first byte.
  ttfb: number | null;
  protocol: string;
  transferSize: number | null;
  // '' is the network, 'cache' the browser's HTTP cache, null when the
  // browser does not report deliveryType at all.
  deliveryType: string | null;
  worker: WorkerState;
}

type NavEntry = PerformanceNavigationTiming & { deliveryType?: string };

function readNavigation(): NavFacts {
  let worker: WorkerState = 'none';
  try {
    if (navigator.serviceWorker?.controller) worker = 'bypassed';
  } catch {
    worker = 'none';
  }
  try {
    const e = performance.getEntriesByType('navigation')[0] as NavEntry | undefined;
    if (!e) return { ttfb: null, protocol: '', transferSize: null, deliveryType: null, worker };
    if (worker !== 'none' && e.workerStart > 0) worker = 'handled';
    const ttfb = e.responseStart > 0 && e.requestStart > 0 ? Math.max(0, e.responseStart - e.requestStart) : null;
    return {
      ttfb,
      protocol: e.nextHopProtocol || '',
      transferSize: e.transferSize > 0 ? e.transferSize : null,
      deliveryType: typeof e.deliveryType === 'string' ? e.deliveryType : null,
      worker,
    };
  } catch {
    return { ttfb: null, protocol: '', transferSize: null, deliveryType: null, worker };
  }
}

// --- the re-fetch ------------------------------------------------------------------

type ProbeStatus = 'pending' | 'edge' | 'no-edge';

interface Probe {
  status: ProbeStatus;
  edge: Edge | null;
  roundTripMs: number | null;
  runs: number;
}

const IDLE: Probe = { status: 'pending', edge: null, roundTripMs: null, runs: 0 };

// Below this the two places are the same place as far as a map this size
// and a time zone can tell, so no arc and no distance.
const SAME_PLACE_KM = 150;
const DESKTOP_ASPECT = 2.2;
const MOBILE_ASPECT = 1.25;
const MOBILE_QUERY = '(max-width: 639px)';
const STAMP_MS = 2000;
const WORLD: ViewBox = { x: 0, y: 0, w: 360, h: 180 };
const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';

// The packet's trip on the map takes the measured round trip, stretched so
// that 50 ms reads as about 1.2 s, and held between 0.9 s and 2.6 s so a
// very fast or a very slow edge still reads as one trip.
const PACKET_SCALE = 24;
const PACKET_MIN_MS = 900;
const PACKET_MAX_MS = 2600;
// The packet's radius on screen, in pixels: a little under the 9 px dot it
// leaves from, so it comes out from under it and goes back under it.
const PACKET_PX = 4;

function packetMs(rtt: number | null): number {
  return Math.max(PACKET_MIN_MS, Math.min(PACKET_MAX_MS, (rtt ?? 50) * PACKET_SCALE));
}

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setMatches(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [query]);
  return matches;
}

type Side = 'left' | 'right' | 'above' | 'below';

const SIDE_CLASS: Record<Side, string> = {
  left: styles.labelLeft,
  right: styles.labelRight,
  above: styles.labelAbove,
  below: styles.labelBelow,
};

// A label goes toward the open side of the frame, unless two dots share a
// city, in which case one goes above and the other below.
function sideFor(p: LatLon, vb: ViewBox): Side {
  const [x] = project(p);
  return (x - vb.x) / vb.w > 0.6 ? 'left' : 'right';
}

function deliveryWords(d: string | null): string {
  if (d === null) return 'not disclosed by this browser';
  if (d === '') return 'the network';
  if (d === 'cache') return "your browser's HTTP cache";
  if (d === 'navigational-prefetch') return 'a prefetch';
  return d;
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

// --- pieces ----------------------------------------------------------------------

interface BarProps {
  // Start and end in percent of the axis.
  from: number;
  to: number;
  kind: 'solid' | 'outline' | 'edge';
  on: boolean;
}

function Bar({ from, to, kind, on }: BarProps) {
  const width = Math.max(0, Math.min(100 - from, to - from));
  return (
    <span
      className={`${styles.bar} ${kind === 'outline' ? styles.barOutline : kind === 'edge' ? styles.barEdge : styles.barSolid}`}
      style={{ left: `${from.toFixed(2)}%`, width: `${width.toFixed(2)}%` }}
      data-on={on ? '' : undefined}
    />
  );
}

// A few words in the track, in place of a bar. Keyed on the run by the
// caller, it fades in at the row's turn once a trace has landed.
function Word({ run, children }: { run: number; children: React.ReactNode }) {
  return (
    <span className={styles.trackWord} data-in={run > 0 ? '' : undefined}>
      {children}
    </span>
  );
}

interface HopProps {
  label: string;
  sub: string;
  value: string;
  sentence: string;
  // Either bars on the shared axis or a few words in the track.
  track: React.ReactNode;
  testId?: string;
  i: number;
  // How many traces have landed. The note remounts on each one and fades up
  // at this row's turn, 80 ms after its bar starts to fill; at zero, the
  // placeholders, nothing moves.
  run: number;
}

function Hop({ label, sub, value, sentence, track, testId, i, run }: HopProps) {
  return (
    <li className={styles.hop} data-testid={testId} style={{ '--i': i } as React.CSSProperties}>
      <div className={styles.hopHead}>
        <span className={styles.hopLabel}>
          {label}
          <span className={styles.hopSub}>{sub}</span>
        </span>
        <span className={styles.track} aria-hidden>
          {track}
        </span>
        <span className={styles.hopValue}>{value}</span>
      </div>
      <p key={run} className={styles.hopNote} data-in={run > 0 ? '' : undefined}>
        {sentence}
      </p>
    </li>
  );
}

function Marker({
  pos,
  vb,
  side,
  city,
  sub,
  kind,
}: {
  pos: LatLon;
  vb: ViewBox;
  side: Side;
  city: string;
  sub: string;
  kind: 'you' | 'edge' | 'origin';
}) {
  const at = percentIn(pos, vb);
  const dot = kind === 'you' ? styles.dotYou : kind === 'edge' ? styles.dotEdge : styles.dotOrigin;
  return (
    <div className={styles.marker} style={at} aria-hidden>
      <span className={`${styles.dot} ${dot}`} />
      <span className={`${styles.label} ${SIDE_CLASS[side]}`}>
        <span className={styles.labelCity}>{city}</span>
        <span className={styles.labelSub}>{sub}</span>
      </span>
    </div>
  );
}

function Fact({ k, children, mono }: { k: string; children: React.ReactNode; mono?: boolean }) {
  return (
    <div className={styles.fact}>
      <dt className={styles.factKey}>{k}</dt>
      <dd className={mono ? `${styles.factValue} ${styles.mono}` : styles.factValue}>{children}</dd>
    </div>
  );
}

// --- the component ----------------------------------------------------------------

export default function Trace() {
  const visitor = useVisitor();
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const reduced = useMediaQuery(REDUCED_QUERY);
  const [nav, setNav] = useState<NavFacts | null>(null);
  const [probe, setProbe] = useState<Probe>(IDLE);
  const inflight = useRef(false);
  const alive = useRef(true);
  // The packet on the map: the SMIL element that moves it, and whether it
  // is in flight (it is hidden at rest, under the dot it left from).
  const packetRef = useRef<SVGAnimateMotionElement>(null);
  const [packetOn, setPacketOn] = useState(false);
  // The map's rendered width, to size the packet in pixels whatever the
  // frame: the viewBox zooms from a region to the world, a radius in its
  // units would not.
  const mapRef = useRef<HTMLDivElement>(null);
  const [mapPx, setMapPx] = useState(0);

  useEffect(() => {
    const el = mapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      if (w > 0) setMapPx(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const trace = useCallback(async () => {
    if (inflight.current) return;
    inflight.current = true;
    setProbe((p) => ({ ...p, status: 'pending' }));
    let edge: Edge | null = null;
    let roundTripMs: number | null = null;
    try {
      const t0 = performance.now();
      // HEAD: no body comes back, and the site's service worker only
      // handles GET, so this goes straight to the network.
      const res = await fetch(location.pathname, { method: 'HEAD', cache: 'no-store' });
      roundTripMs = performance.now() - t0;
      edge = parseEdge((name) => res.headers.get(name));
    } catch {
      edge = null;
    }
    inflight.current = false;
    if (!alive.current) return;
    const present = edge !== null && edge.present;
    setProbe((p) => ({
      status: present ? 'edge' : 'no-edge',
      edge: present ? edge : null,
      roundTripMs,
      runs: p.runs + 1,
    }));
  }, []);

  useEffect(() => {
    alive.current = true;
    setNav(readNavigation());
    void trace();
    const stamp = window.setTimeout(() => unlockDiscovery('trace'), STAMP_MS);
    return () => {
      alive.current = false;
      window.clearTimeout(stamp);
    };
  }, [trace]);

  const edge = probe.edge;
  const pop = edge?.pop ?? null;
  const shield = edge?.shield ?? null;
  const region = edge?.githubRegion ?? null;
  const rt = probe.roundTripMs;
  const ve = edge?.edgeMs ?? null;
  const fromBrowserCache = nav?.deliveryType === 'cache';
  const ttfb = nav && !fromBrowserCache ? nav.ttfb : null;
  const pending = probe.status === 'pending';
  const placed = visitor !== null && visitor.known;

  // --- the axis -------------------------------------------------------------------
  const measured = rt !== null || ttfb !== null;
  const axisMax = niceMax(Math.max(rt ?? 0, ttfb ?? 0, ve ?? 0));
  const pct = (ms: number) => Math.max(0, Math.min(100, (ms / axisMax) * 100));
  // The edge's time sits somewhere inside the round trip; where exactly is
  // not reported, so it is drawn in the middle and the note says so.
  const edgeFrom = rt !== null && ve !== null && ve <= rt ? pct((rt - ve) / 2) : 0;

  // --- the words ------------------------------------------------------------------
  const kmToEdge = placed && pop?.pos ? distanceKm(visitor.pos, pop.pos) : null;

  const youSub = visitor ? (visitor.known ? `${visitor.label}, by your clock` : 'by your clock') : 'by your clock';
  const youValue = rt !== null ? `${fmtMs(rt)} round trip` : pending ? 'measuring' : 'not measured';
  const youPosition = visitor
    ? visitor.known
      ? `Your position is ${visitor.label}, roughly, from your clock's time zone and not from your address; it stays on this page.`
      : `Your clock's time zone (${visitor.zone}) is not one this page can place, so no distance is shown.`
    : 'Reading your clock.';
  const youPage = nav
    ? fromBrowserCache
      ? "This copy came from your browser's own cache, so no request left for it at all."
      : nav.ttfb !== null
        ? `This page's first byte arrived ${fmtMs(nav.ttfb)} after the request left.`
        : 'Your browser did not record a first byte time for this page.'
    : '';

  const workerTrack = nav ? (nav.worker === 'handled' ? 'answered this page' : nav.worker === 'bypassed' ? 'installed, not used' : 'none') : '';
  const workerValue = nav ? (nav.worker === 'handled' ? 'in the path' : 'not in the path') : 'checking';
  const workerSentence = nav
    ? nav.worker === 'handled'
      ? "The site's worker answered this page load from its own cache, ahead of the network; the re-fetch went past it, because it only handles GET."
      : nav.worker === 'bypassed'
        ? 'A worker is installed for this site, but this page load went to the network directly.'
        : 'No service worker controls this page in this browser; one is installed on the first visit and takes over from the next.'
    : 'Checking for a service worker.';

  const edgeLabel = pop ? `Fastly edge, ${pop.city}` : 'Fastly edge';
  const edgeSub = pop ? pop.raw : pending && !edge ? 'asking' : 'not on this copy';
  const edgeValue = ve !== null ? `${fmtMs(ve)} at the edge` : pending && !edge ? 'measuring' : 'not available';
  const edgeSentence = (() => {
    if (!edge || !pop) {
      return pending ? 'Asking the edge which node answered.' : 'This copy did not come through Fastly, so there is no cache node to name.';
    }
    const parts: string[] = [];
    if (kmToEdge !== null) {
      if (kmToEdge < SAME_PLACE_KM) parts.push(`${pop.city} is in your part of the world, close enough that the wire is not the cost.`);
      else
        parts.push(
          `${pop.city} is about ${fmtKm(kmToEdge)} from you by great circle, about ${fmtMs(Math.max(1, Math.round(lightMs(kmToEdge))))} at the speed of light in fibre each way.`,
        );
    } else if (pop.known) {
      parts.push(`${pop.city}, ${pop.country}, is the Fastly node that answered.`);
    } else {
      parts.push(`Fastly's node ${pop.code} answered; its city is not in this page's table.`);
    }
    if (shield) parts.push(`The request came through the ${shield.city} shield on the way, which keeps traffic off the origin.`);
    if (edge.cache === 'hit') parts.push(`It had a copy${edge.age !== null ? `, ${fmtAge(edge.age)}` : ''}.`);
    else if (edge.cache === 'miss') parts.push('It did not have a copy.');
    return parts.join(' ');
  })();

  const originLabel = region ? `GitHub Pages origin, ${region.city}` : 'GitHub Pages origin';
  const originSub = region ? region.name : 'github.com';
  const originTrack = edge
    ? edge.cache === 'hit'
      ? 'not asked'
      : edge.cache === 'miss'
        ? `asked, inside the edge's ${fmtMs(ve)}`
        : edge.cache === 'pass'
          ? 'passed through'
          : 'not reported'
    : pending
      ? 'waiting for the edge'
      : 'not traced';
  const originValue = edge ? (edge.cache === 'hit' ? fmtAge(edge.age) : edge.cache === 'miss' ? 'asked' : edge.cache === 'pass' ? 'asked' : 'not available') : pending ? '' : 'not available';
  const originNote = edge
    ? `${originSentence(edge)}${region ? ` The copy names GitHub's ${region.city} region (${region.name}) as its source.` : ''}`
    : pending
      ? 'Waiting for the edge to say whether it asked.'
      : 'Without an edge in the path there is nothing to say about the origin from here.';

  // --- the map ---------------------------------------------------------------------
  const aspect = isMobile ? MOBILE_ASPECT : DESKTOP_ASPECT;
  const vb = useMemo(() => {
    const pts: LatLon[] = [];
    if (placed) pts.push(visitor.pos);
    if (pop?.pos) pts.push(pop.pos);
    if (region?.pos) pts.push(region.pos);
    return pts.length ? frame(pts, aspect, isMobile ? 110 : 100) : WORLD;
  }, [placed, visitor, pop, region, aspect, isMobile]);
  const viewBox = `${vb.x.toFixed(2)} ${vb.y.toFixed(2)} ${vb.w.toFixed(2)} ${vb.h.toFixed(2)}`;

  const legToEdge = placed && pop?.pos && distanceKm(visitor.pos, pop.pos) >= SAME_PLACE_KM ? greatCircle(visitor.pos, pop.pos) : null;
  const arcToEdge = legToEdge ? pathFrom(legToEdge) : null;
  // Drawn whenever the origin was asked, even between neighbours, because
  // the line is the fact: the request went on past the edge.
  const legToOrigin = edge?.cache === 'miss' && pop?.pos && region?.pos ? greatCircle(pop.pos, region.pos) : null;
  const arcToOrigin = legToOrigin ? pathFrom(legToOrigin) : null;
  // The packet's path: out along each leg that is drawn and back along it,
  // so it turns at the edge on a hit and goes on to the origin on a miss.
  // Same points as the arcs, so it rides exactly on them.
  const outward = [...(legToEdge ?? []), ...(legToOrigin ?? [])];
  const packetPath = outward.length ? pathFrom([...outward, ...outward.slice().reverse()]) : null;
  const packetDur = packetMs(rt);
  // The frame fills the map's width (same aspect), so one unit is mapPx /
  // vb.w pixels; before the first measurement, about 1.6 at the world frame.
  const packetR = mapPx > 0 ? (PACKET_PX * vb.w) / mapPx : vb.w / 225;

  // Send the packet once per trace that reached the edge, and again on
  // "Trace again". Under reduced motion the circle is not rendered at all.
  useEffect(() => {
    if (reduced || probe.status !== 'edge' || !packetPath) return;
    const el = packetRef.current;
    if (!el) return;
    const done = () => setPacketOn(false);
    el.addEventListener('endEvent', done);
    const raf = requestAnimationFrame(() => {
      setPacketOn(true);
      el.beginElement();
    });
    // A belt for a browser that never fires endEvent.
    const stop = window.setTimeout(done, packetDur + 200);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(stop);
      el.removeEventListener('endEvent', done);
    };
  }, [reduced, probe.status, probe.runs, packetPath, packetDur]);

  const sides = useMemo(() => {
    let y: Side = placed ? sideFor(visitor.pos, vb) : 'right';
    let e: Side = pop?.pos ? sideFor(pop.pos, vb) : 'right';
    let o: Side = region?.pos ? sideFor(region.pos, vb) : 'right';
    const youNearEdge = placed && pop?.pos ? distanceKm(visitor.pos, pop.pos) < SAME_PLACE_KM : false;
    const originNearEdge = pop?.pos && region?.pos ? distanceKm(pop.pos, region.pos) < SAME_PLACE_KM : false;
    if (youNearEdge && originNearEdge) {
      y = 'below';
      o = 'above';
    } else if (youNearEdge) {
      y = 'below';
      e = 'above';
    } else if (originNearEdge) {
      o = 'above';
      e = 'below';
    }
    return { you: y, edge: e, origin: o };
  }, [placed, visitor, pop, region, vb]);

  const mapLabel = (() => {
    const you = placed ? `you, ${visitor.label}` : 'you, position unknown';
    if (!pop) return `Map of the route: ${you}; no Fastly node to show yet.`;
    const edgePart = `Fastly's node in ${pop.city}`;
    const originPart = region
      ? edge?.cache === 'miss'
        ? `, then on to GitHub's ${region.city} region, which was asked`
        : `; GitHub's ${region.city} region was not asked`
      : '';
    return `Map of the route: from ${you} to ${edgePart}${originPart}.`;
  })();

  // --- the facts --------------------------------------------------------------------
  const asking = 'asking the edge';
  const absent = 'not available';
  const edgeFact = (v: string | null) => (v ? v : pending && !edge ? asking : absent);

  const servedBy = pop ? `${pop.city} (${pop.code})${shield ? `, through the ${shield.city} shield (${shield.code})` : ''}` : null;
  const cacheFact = edge
    ? edge.cache === 'hit'
      ? `hit, ${fmtAge(edge.age)}${edge.hits !== null ? `, served ${plural(edge.hits, 'time')} from the edge` : ''}`
      : edge.cache === 'miss'
        ? 'miss, the origin was asked'
        : edge.cache === 'pass'
          ? 'pass, not cached at the edge'
          : 'not reported'
    : null;
  const pathFact = edge ? `${edge.viaVarnish ? 'via 1.1 varnish' : 'no via header'}${edge.server ? `, server ${edge.server}` : ''}` : null;

  const stateText = pending
    ? 'Asking the edge...'
    : probe.status === 'edge'
      ? probe.runs === 1
        ? 'Traced once.'
        : `Traced ${plural(probe.runs, 'time')}; the numbers are from the last one.`
      : "This copy did not come through Fastly's edge, so there is no edge to trace; on sagarbudhathoki.com it would show the cache node that served you.";

  return (
    <div className={styles.trace}>
      <section className={styles.section} aria-labelledby="hops-h">
        <h2 id="hops-h" className={styles.h2}>
          The hops
        </h2>
        <ol className={styles.hops} data-testid="trace-hops">
          <Hop
            i={0}
            run={probe.runs}
            testId="trace-you"
            label="You"
            sub={youSub}
            value={youValue}
            sentence={`${youPosition} ${youPage}`.trim()}
            track={
              <>
                {ttfb !== null ? <Bar from={0} to={pct(ttfb)} kind="outline" on /> : null}
                {rt !== null ? <Bar key={probe.runs} from={0} to={pct(rt)} kind="solid" on /> : null}
                {ttfb === null && rt === null ? (
                  <span className={styles.trackWord}>{pending ? 'measuring' : 'nothing measured'}</span>
                ) : null}
              </>
            }
          />
          <Hop
            i={1}
            run={probe.runs}
            testId="trace-worker"
            label="Service worker"
            sub="on this site"
            value={workerValue}
            sentence={workerSentence}
            track={<span className={styles.trackWord}>{workerTrack}</span>}
          />
          <Hop
            i={2}
            run={probe.runs}
            testId="trace-edge"
            label={edgeLabel}
            sub={edgeSub}
            value={edgeValue}
            sentence={edgeSentence}
            track={
              ve !== null ? (
                <Bar key={probe.runs} from={edgeFrom} to={edgeFrom + pct(ve)} kind="edge" on />
              ) : (
                <Word key={probe.runs} run={probe.runs}>
                  {pending && !edge ? 'asking the edge' : edge ? 'edge time not reported' : 'no edge in the path'}
                </Word>
              )
            }
          />
          <Hop
            i={3}
            run={probe.runs}
            testId="trace-origin"
            label={originLabel}
            sub={originSub}
            value={originValue}
            sentence={originNote}
            track={
              <Word key={probe.runs} run={probe.runs}>
                {originTrack}
              </Word>
            }
          />
        </ol>
        <div className={styles.axisRow} aria-hidden>
          <span />
          <span className={styles.axis}>
            {measured ? (
              <>
                <span className={styles.axisTick} data-edge="start">
                  0
                </span>
                <span className={styles.axisTick} style={{ left: '50%' }}>
                  {fmtMs(axisMax / 2)}
                </span>
                <span className={styles.axisTick} data-edge="end" style={{ left: '100%' }}>
                  {fmtMs(axisMax)}
                </span>
              </>
            ) : null}
          </span>
          <span />
        </div>
        <p className={styles.legend}>
          <span className={styles.legendItem}>
            <span className={`${styles.swatch} ${styles.swatchOutline}`} aria-hidden /> first byte of this page load
          </span>
          <span className={styles.legendItem}>
            <span className={`${styles.swatch} ${styles.swatchSolid}`} aria-hidden /> round trip of the re-fetch
          </span>
          <span className={styles.legendItem}>
            <span className={`${styles.swatch} ${styles.swatchEdge}`} aria-hidden /> time at the edge, drawn mid round trip
            because where inside it fell is not reported
          </span>
        </p>
        <p className={styles.state} data-testid="trace-state" data-state={probe.status} aria-live="polite">
          <span>{stateText}</span>{' '}
          <button type="button" className={styles.again} onClick={() => void trace()}>
            Trace again
          </button>
        </p>
      </section>

      <section className={styles.section} aria-labelledby="map-h">
        <h2 id="map-h" className={styles.h2}>
          On the map
        </h2>
        <div className={styles.map} data-testid="trace-map" ref={mapRef}>
          <svg className={styles.svg} viewBox={viewBox} preserveAspectRatio="xMidYMid meet" role="img" aria-label={mapLabel}>
            <path className={styles.land} d={WORLD_LAND_PATH} />
            {arcToEdge ? <path className={styles.arc} d={arcToEdge} /> : null}
            {arcToOrigin ? <path className={styles.arcOrigin} d={arcToOrigin} data-testid="trace-origin-arc" /> : null}
            {packetPath && !reduced ? (
              <circle className={styles.packet} r={packetR.toFixed(3)} data-testid="trace-packet" data-on={packetOn ? '' : undefined} aria-hidden>
                <animateMotion ref={packetRef} path={packetPath} dur={`${packetDur}ms`} begin="indefinite" fill="freeze" />
              </circle>
            ) : null}
          </svg>
          <div className={styles.overlay}>
            {region?.pos ? <Marker pos={region.pos} vb={vb} side={sides.origin} city={region.city} sub="origin" kind="origin" /> : null}
            {pop?.pos ? <Marker pos={pop.pos} vb={vb} side={sides.edge} city={pop.city} sub="edge" kind="edge" /> : null}
            {placed ? <Marker pos={visitor.pos} vb={vb} side={sides.you} city="you" sub={visitor.label} kind="you" /> : null}
          </div>
        </div>
        <p className={styles.mapFoot}>
          {placed
            ? 'Your dot is the reference city of your time zone, which is as close as a clock gets.'
            : 'Your dot is missing because your time zone is not one this page can place.'}{' '}
          {arcToOrigin ? 'The dashed line is the edge asking the origin, drawn because the cache missed.' : pop ? 'No dashed line because the edge had a copy and the origin was not asked.' : ''}
        </p>
      </section>

      <section className={styles.section} aria-labelledby="facts-h">
        <h2 id="facts-h" className={styles.h2}>
          The headers, in words
        </h2>
        <dl className={styles.facts} data-testid="trace-facts">
          <Fact k="Served by">{edgeFact(servedBy)}</Fact>
          <Fact k="Cache">{edgeFact(cacheFact)}</Fact>
          <Fact k="Edge time">{edge ? fmtMs(ve) : pending ? asking : absent}</Fact>
          <Fact k="Round trip, re-fetch">{rt !== null ? fmtMs(rt) : pending ? 'measuring' : absent}</Fact>
          <Fact k="First byte, this page">{nav ? fmtMs(nav.ttfb) : 'reading'}</Fact>
          <Fact k="Protocol">{nav ? protocolLabel(nav.protocol) : 'reading'}</Fact>
          <Fact k="Delivered from">{nav ? deliveryWords(nav.deliveryType) : 'reading'}</Fact>
          <Fact k="Transfer size">{nav ? fmtBytes(nav.transferSize) : 'reading'}</Fact>
          <Fact k="GitHub edge region">{edgeFact(region ? `${region.city} (${region.name})` : null)}</Fact>
          <Fact k="Path">{edgeFact(pathFact)}</Fact>
          <Fact k="Fastly request id" mono>
            {edgeFact(edge?.fastlyId ?? null)}
          </Fact>
          <Fact k="GitHub request id" mono>
            {edgeFact(edge?.githubId ?? null)}
          </Fact>
        </dl>
        <p className={styles.foot}>
          The two request ids are the ones Fastly and GitHub gave this request. Quote them in a bug report and
          someone can find the log line.
        </p>
      </section>

      <section className={styles.section} aria-labelledby="more-h">
        <h2 id="more-h" className={styles.h2}>
          The same request, two other ways
        </h2>
        <p className={styles.prose}>
          The request phase by phase, DNS to first paint, with the explanation beside each of your own numbers, is{' '}
          <Link href="/learn/request/" className={styles.link}>
            This page, timed
          </Link>
          . The view from the other side, a probe that asks for the home page every fifteen minutes and keeps the
          log, is on{' '}
          <Link href="/status/" className={styles.link}>
            the status page
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
