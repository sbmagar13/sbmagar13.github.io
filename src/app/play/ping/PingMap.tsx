'use client';

// The board for one round: the two places, the land under them, and the
// great circle between them, dashed until the answer is in and then drawn in
// the signal colour. Same drawing rules as the home page atlas.

import { useMemo } from 'react';
import { WORLD_LAND_PATH } from '@/data/world-land';
import { frame, greatCircle, pathFrom, percentIn, project, type LatLon, type ViewBox } from '@/components/Atlas/geo';
import { useWidth } from '@/components/Play/hooks';
import type { Place } from './logic';
import styles from './game.module.css';

type Side = 'left' | 'right' | 'above' | 'below';
type Align = 'start' | 'center' | 'end';

const DESKTOP_ASPECT = 2.2;
const MOBILE_ASPECT = 1.25;

// Longitude turned by 180 degrees, so a hop across the Pacific runs through
// the middle of the frame instead of off both edges. The land is drawn
// twice, shifted, to match.
function turn(p: LatLon): LatLon {
  return { lat: p.lat, lon: p.lon >= 0 ? p.lon - 180 : p.lon + 180 };
}

function pct(p: LatLon, vb: ViewBox): { x: number; y: number } {
  const [x, y] = project(p);
  return { x: ((x - vb.x) / vb.w) * 100, y: ((y - vb.y) / vb.h) * 100 };
}

// Where a label sits relative to its dot: away from the other place, on the
// side the arc does not bulge toward, and never hanging off the edge of the
// frame. `bulgeUp` is true when the great circle rises above the straight
// line between the two dots (a northern hemisphere hop).
function placeLabel(
  p: { x: number; y: number },
  o: { x: number; y: number },
  bulgeUp: boolean,
  mobile: boolean,
): { side: Side; align: Align } {
  const dx = o.x - p.x;
  const dy = o.y - p.y;
  const align: Align = p.x < 18 ? 'start' : p.x > 82 ? 'end' : 'center';
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  if (horizontal && !mobile) {
    const s: Side = dx > 0 ? 'left' : 'right';
    const edge = (s === 'left' && p.x < 18) || (s === 'right' && p.x > 82);
    if (!edge) return { side: s, align: 'center' };
  }
  let s: Side = horizontal ? (bulgeUp ? 'below' : 'above') : dy > 0 ? 'above' : 'below';
  if (s === 'above' && p.y < 12) s = 'below';
  if (s === 'below' && p.y > 88) s = 'above';
  return { side: s, align };
}

const SIDE_CLASS: Record<Side, string> = {
  left: styles.labelLeft,
  right: styles.labelRight,
  above: styles.labelAbove,
  below: styles.labelBelow,
};

const ALIGN_CLASS: Record<Align, string> = {
  start: styles.alignStart,
  center: '',
  end: styles.alignEnd,
};

function Marker({ place, vb, side, align }: { place: Place; vb: ViewBox; side: Side; align: Align }) {
  const at = percentIn(place, vb);
  const dot = place.kind === 'you' ? styles.dotYou : styles.dotCity;
  return (
    <div className={styles.marker} style={at} aria-hidden>
      <span className={`${styles.dot} ${dot}`} />
      <span className={`${styles.label} ${SIDE_CLASS[side]} ${ALIGN_CLASS[align]}`}>
        {place.name}
        <span className={styles.labelSub}>{place.sub}</span>
      </span>
    </div>
  );
}

export default function PingMap({
  from,
  to,
  revealed,
  mobile,
}: {
  from: Place;
  to: Place;
  revealed: boolean;
  mobile: boolean;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const turned = Math.abs(from.lon - to.lon) > 180;

  const view = useMemo(() => {
    const a: Place = turned ? { ...from, ...turn(from) } : from;
    const b: Place = turned ? { ...to, ...turn(to) } : to;
    // Frame the whole arc, not just its ends: a long hop bulges toward the pole.
    const curve = greatCircle(a, b);
    const vb = frame(curve, mobile ? MOBILE_ASPECT : DESKTOP_ASPECT, mobile ? 60 : 70);
    const pa = pct(a, vb);
    const pb = pct(b, vb);
    const onTop = Math.abs(pa.x - pb.x) < 1.5 && Math.abs(pa.y - pb.y) < 2;
    const mid = curve[Math.floor(curve.length / 2)];
    const bulgeUp = mid.lat > (a.lat + b.lat) / 2;
    const la = onTop ? { side: 'below' as Side, align: 'center' as Align } : placeLabel(pa, pb, bulgeUp, mobile);
    const lb = onTop ? { side: 'above' as Side, align: 'center' as Align } : placeLabel(pb, pa, bulgeUp, mobile);
    const grat: string[] = [];
    for (let x = 0; x <= 360; x += 15) if (x >= vb.x && x <= vb.x + vb.w) grat.push(`M${x} ${vb.y}V${vb.y + vb.h}`);
    for (let y = 0; y <= 180; y += 15) if (y >= vb.y && y <= vb.y + vb.h) grat.push(`M${vb.x} ${y}H${vb.x + vb.w}`);
    return { a, b, vb, la, lb, arc: pathFrom(curve), graticule: grat.join('') };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from.lat, from.lon, from.name, to.lat, to.lon, to.name, turned, mobile]);

  const { a, b, vb, la, lb, arc, graticule } = view;
  const viewBox = `${vb.x.toFixed(2)} ${vb.y.toFixed(2)} ${vb.w.toFixed(2)} ${vb.h.toFixed(2)}`;
  // Stroke width in map units that lands at 1.5px on screen.
  const arcWidth = 1.5 / ((width || 720) / vb.w);
  const key = `${from.name}:${to.name}`;

  return (
    <div className={`${styles.map} ${mobile ? styles.mapMobile : ''}`} ref={ref}>
      <svg
        className={styles.svg}
        viewBox={viewBox}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={`Map of ${from.name} and ${to.name} with the great circle between them`}
      >
        <path className={styles.graticule} d={graticule} />
        {turned ? (
          <>
            <path className={styles.land} d={WORLD_LAND_PATH} transform="translate(-180 0)" />
            <path className={styles.land} d={WORLD_LAND_PATH} transform="translate(180 0)" />
          </>
        ) : (
          <path className={styles.land} d={WORLD_LAND_PATH} />
        )}
        <path className={styles.guide} d={arc} />
        <path
          key={key}
          className={`${styles.arc} ${revealed ? styles.arcOn : ''}`}
          d={arc}
          pathLength={1}
          style={{ strokeWidth: arcWidth }}
        />
      </svg>
      <div className={styles.overlay}>
        <Marker place={a} vb={vb} side={la.side} align={la.align} />
        <Marker place={b} vb={vb} side={lb.side} align={lb.align} />
      </div>
    </div>
  );
}
