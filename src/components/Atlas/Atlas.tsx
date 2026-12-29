'use client';

// =============================================================================
// The atlas: the one instrument on the home page.
//
// A quiet map that shows four fixed facts (Kathmandu, and the three AWS
// regions Sagar runs) and three live ones measured in the visitor's own
// browser: where they roughly are (from their clock's time zone), how far
// that is from Kathmandu, and the round-trip time to each region right now.
// The day/night line is drawn for the current minute, and the page's theme
// follows the sun at the visitor's position unless they have toggled it.
//
// Nothing here talks to a server of ours. The only requests leave for the
// public AWS health endpoints, and no visitor data leaves the page.
// =============================================================================

import { useEffect, useMemo, useRef, useState } from 'react';
import { WORLD_LAND_PATH } from '@/data/world-land';
import {
  distanceKm,
  frame,
  greatCircle,
  nightPath,
  pathFrom,
  percentIn,
  terminatorLine,
  type LatLon,
  type ViewBox,
} from './geo';
import type { Ping } from './ping';
import { useLatency, useVisitor, measureAgain, clock, hourIn, HOME_ZONE } from '@/components/Site/visitor';
import styles from './atlas.module.css';

const HOME: LatLon = { lat: 27.72, lon: 85.32 };

type Side = 'left' | 'right' | 'above' | 'below';

interface Region {
  id: string;
  city: string;
  role: string;
  pos: LatLon;
  side: Side;
  // Phones frame the map tighter, so a label that hangs off the left edge
  // on desktop moves above its dot there.
  sideMobile: Side;
}

const REGIONS: Region[] = [
  { id: 'eu-north-1', city: 'Stockholm', role: 'production', pos: { lat: 59.33, lon: 18.07 }, side: 'right', sideMobile: 'right' },
  { id: 'eu-west-1', city: 'Dublin', role: 'disaster recovery standby', pos: { lat: 53.35, lon: -6.26 }, side: 'left', sideMobile: 'above' },
  { id: 'eu-central-1', city: 'Frankfurt', role: 'observability and paging', pos: { lat: 50.11, lon: 8.68 }, side: 'below', sideMobile: 'below' },
];

const DESKTOP_ASPECT = 2.2;
const MOBILE_ASPECT = 1.25;
const MOBILE_QUERY = '(max-width: 639px)';
const CLOCK_TICK_MS = 30_000;
// Below this the visitor is effectively at the point, so no arc is drawn.
const SAME_PLACE_KM = 150;

const SIDE_CLASS: Record<Side, string> = {
  left: styles.labelLeft,
  right: styles.labelRight,
  above: styles.labelAbove,
  below: styles.labelBelow,
};

const OPPOSITE: Record<Side, Side> = {
  left: 'right',
  right: 'left',
  above: 'below',
  below: 'above',
};

// --- small hooks -------------------------------------------------------------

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

function useNow(everyMs: number): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

// Eases a number up from zero once, when the target first arrives.
function useCountUp(target: number | null, reduced: boolean): number | null {
  const [value, setValue] = useState<number | null>(null);
  useEffect(() => {
    if (target === null) {
      setValue(null);
      return;
    }
    if (reduced) {
      setValue(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const duration = 650;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / duration);
      const eased = 1 - (1 - k) ** 3;
      setValue(Math.round(target * eased));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced]);
  return value;
}

// --- formatting --------------------------------------------------------------

const KM = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

// --- pieces ------------------------------------------------------------------

function LiveMs({ ping, reduced }: { ping: Ping; reduced: boolean }) {
  const shown = useCountUp(ping.status === 'ok' ? ping.ms : null, reduced);
  if (ping.status === 'blocked') return <span className={styles.muted}>blocked</span>;
  if (ping.status !== 'ok' || shown === null) {
    return (
      <span className={styles.muted} aria-label="measuring">
        &hellip;
      </span>
    );
  }
  return (
    <span className={styles.live}>
      {shown}
      <span className={styles.unit}> ms</span>
    </span>
  );
}

interface MarkerProps {
  pos: LatLon;
  vb: ViewBox;
  kind: 'region' | 'home' | 'you';
  // null draws the dot with no label at all.
  side: Side | null;
  title: string;
  sub?: string;
}

function Marker({ pos, vb, kind, side, title, sub }: MarkerProps) {
  const at = percentIn(pos, vb);
  const dotClass =
    kind === 'you' ? styles.dotYou : kind === 'home' ? styles.dotHome : styles.dotRegion;
  return (
    <div className={styles.marker} style={at} aria-hidden>
      <span className={`${styles.dot} ${dotClass}`} />
      {side ? (
        <span className={`${styles.label} ${SIDE_CLASS[side]}`}>
          {title}
          {sub ? <span className={styles.labelSub}>{sub}</span> : null}
        </span>
      ) : null}
    </div>
  );
}

// --- the component -----------------------------------------------------------

export default function Atlas() {
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const now = useNow(CLOCK_TICK_MS);
  // Location and round trips come from the shared visitor store, so the
  // system model and the map agree and nothing is measured twice.
  const visitor = useVisitor();
  const { pings, measuredAt } = useLatency() as { pings: Record<string, Ping>; measuredAt: Date | null };

  const aspect = isMobile ? MOBILE_ASPECT : DESKTOP_ASPECT;
  const vb = useMemo(() => {
    const pts = [...REGIONS.map((r) => r.pos), HOME];
    if (visitor) pts.push(visitor.pos);
    return frame(pts, aspect, isMobile ? 110 : 100);
  }, [visitor, aspect, isMobile]);
  const viewBox = `${vb.x.toFixed(2)} ${vb.y.toFixed(2)} ${vb.w.toFixed(2)} ${vb.h.toFixed(2)}`;

  // Pixels per map unit, so arcs can carry a stroke width in map units that
  // comes out as a steady 1.5px on screen.
  const mapRef = useRef<HTMLDivElement>(null);
  const [mapWidth, setMapWidth] = useState(1000);
  useEffect(() => {
    const el = mapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setMapWidth(entry.contentRect.width || 1000));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const arcWidth = 1.5 / (mapWidth / vb.w);

  // Graticule every 15 degrees, only the lines that cross the frame.
  const graticule = useMemo(() => {
    const d: string[] = [];
    for (let x = 0; x <= 360; x += 15) if (x >= vb.x && x <= vb.x + vb.w) d.push(`M${x} ${vb.y}V${vb.y + vb.h}`);
    for (let y = 0; y <= 180; y += 15) if (y >= vb.y && y <= vb.y + vb.h) d.push(`M${vb.x} ${y}H${vb.x + vb.w}`);
    return d.join('');
  }, [vb]);

  const night = now ? nightPath(now) : null;
  const termLine = now ? terminatorLine(now) : null;

  const arcs = useMemo(() => {
    if (!visitor) return null;
    const toRegions = REGIONS.map((r) => ({
      id: r.id,
      d: distanceKm(visitor.pos, r.pos) < SAME_PLACE_KM ? null : pathFrom(greatCircle(visitor.pos, r.pos)),
    }));
    const toHome =
      distanceKm(visitor.pos, HOME) < SAME_PLACE_KM ? null : pathFrom(greatCircle(visitor.pos, HOME));
    return { toRegions, toHome };
  }, [visitor]);

  // Keep the visitor's label clear of the fixed labels. On Kathmandu itself
  // the home label is above, so "you" goes below. Right on top of a region
  // it takes the side opposite that region's label. Elsewhere inside the
  // European cluster it goes above on desktop, and on phones, where the
  // cluster is a few dozen pixels wide, the label is dropped entirely: the
  // pink dot plus the legend row say the same thing without a pile-up.
  // Anywhere else it points toward the open side of the frame.
  const youSide: Side | null = useMemo(() => {
    if (!visitor) return 'right';
    if (distanceKm(visitor.pos, HOME) < 700) return 'below';
    let nearest: Region | null = null;
    let nearestKm = Infinity;
    for (const r of REGIONS) {
      const km = distanceKm(visitor.pos, r.pos);
      if (km < nearestKm) {
        nearestKm = km;
        nearest = r;
      }
    }
    if (nearest && nearestKm < 700) {
      if (isMobile) return null;
      if (nearestKm < SAME_PLACE_KM) return OPPOSITE[nearest.side];
      return 'above';
    }
    const x = visitor.pos.lon + 180;
    return x - vb.x < vb.w * 0.3 ? 'right' : 'left';
  }, [visitor, vb, isMobile]);

  const kmHome = visitor ? distanceKm(visitor.pos, HOME) : null;
  const homeHour = now ? hourIn(now, HOME_ZONE) : 12;
  const homeState = homeHour >= 7 && homeHour < 23 ? 'awake, probably' : 'asleep, probably';
  const anyOk = Object.values(pings).some((p) => p.status === 'ok');
  const allDone = Object.values(pings).every((p) => p.status === 'ok' || p.status === 'blocked');

  return (
    <section className={styles.atlas} aria-labelledby="atlas-title">
      <h2 id="atlas-title" className={styles.srOnly}>
        Where this is operated from, where it runs, and where you are
      </h2>

      <div className={styles.map} ref={mapRef}>
        <svg
          className={styles.svg}
          viewBox={viewBox}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="Map showing Kathmandu, the three AWS regions in Europe, and your approximate position, with the current day and night line"
        >
          <path className={styles.graticule} d={graticule} />
          <path className={styles.land} d={WORLD_LAND_PATH} />
          {night ? <path className={styles.night} d={night} /> : null}
          {termLine ? <path className={styles.terminator} d={termLine} /> : null}
          {arcs?.toHome ? (
            <path className={`${styles.arcHome} ${styles.arcHomeOn}`} d={arcs.toHome} />
          ) : null}
          {arcs?.toRegions.map((a) =>
            a.d ? (
              <path
                key={a.id}
                className={`${styles.arc} ${pings[a.id]?.status === 'ok' ? styles.arcDrawn : ''}`}
                d={a.d}
                pathLength={1}
                style={{ strokeWidth: arcWidth }}
              />
            ) : null,
          )}
        </svg>

        <div className={styles.overlay}>
          {REGIONS.map((r) => (
            <Marker
              key={r.id}
              pos={r.pos}
              vb={vb}
              kind="region"
              side={isMobile ? r.sideMobile : r.side}
              title={r.id}
              sub={r.city}
            />
          ))}
          <Marker pos={HOME} vb={vb} kind="home" side="above" title="Kathmandu" sub="me" />
          {visitor ? (
            <Marker pos={visitor.pos} vb={vb} kind="you" side={youSide} title="you" sub={visitor.label} />
          ) : null}
        </div>
      </div>

      <ol className={styles.legend}>
        <li className={styles.row}>
          <span className={styles.id}>you</span>
          <span className={styles.meta}>
            <span className={styles.place}>
              {visitor ? `${visitor.label}, by your clock` : 'by your clock'}
            </span>
            <span className={styles.role}>
              {kmHome === null
                ? ''
                : kmHome < 60
                  ? 'same city as me'
                  : `${KM.format(kmHome)} km from Kathmandu`}
            </span>
          </span>
          <span className={styles.value}>{now ? clock(now) : ''}</span>
        </li>
        <li className={styles.row}>
          <span className={styles.id}>Kathmandu</span>
          <span className={styles.meta}>
            <span className={styles.place}>me</span>
            <span className={styles.role}>{now ? homeState : ''}</span>
          </span>
          <span className={styles.value}>{now ? clock(now, HOME_ZONE) : ''}</span>
        </li>
        {REGIONS.map((r) => (
          <li key={r.id} className={styles.row}>
            <span className={styles.id}>{r.id}</span>
            <span className={styles.meta}>
              <span className={styles.place}>{r.city}</span>
              <span className={styles.role}>{r.role}</span>
            </span>
            <span className={styles.value}>
              <LiveMs ping={pings[r.id]} reduced={reduced} />
            </span>
          </li>
        ))}
      </ol>

      <p className={styles.foot} aria-live="polite">
        {!allDone ? (
          <span>Measuring round trips from your browser to each region.</span>
        ) : anyOk ? (
          <span>
            Round trips measured from your browser to each region&rsquo;s AWS health endpoint
            {measuredAt ? ` at ${clock(measuredAt)}` : ''}. Your position comes from your clock&rsquo;s
            time zone and stays on this page.
          </span>
        ) : (
          <span>
            Your browser could not reach AWS just now, probably a content blocker. The map still
            knows where everything is.
          </span>
        )}{' '}
        {allDone ? (
          <button type="button" className={styles.again} onClick={measureAgain}>
            Measure again
          </button>
        ) : null}
      </p>
    </section>
  );
}
