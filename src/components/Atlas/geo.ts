// =============================================================================
// Map math for the home-page atlas. Pure functions, no DOM, no React.
//
// Map space is plain equirectangular in degrees: x = lon + 180, y = 90 - lat.
// So the whole world is the SVG viewBox "0 0 360 180" and every helper below
// can hand back coordinates that drop straight into a path.
// =============================================================================

export interface LatLon {
  lat: number;
  lon: number;
}

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

export function project(p: LatLon): [number, number] {
  return [p.lon + 180, 90 - p.lat];
}

function norm360(d: number): number {
  return ((d % 360) + 360) % 360;
}

function norm180(d: number): number {
  const n = norm360(d);
  return n > 180 ? n - 360 : n;
}

// Haversine great-circle distance in kilometres.
export function distanceKm(a: LatLon, b: LatLon): number {
  const R = 6371;
  const dLat = (b.lat - a.lat) * DEG;
  const dLon = (b.lon - a.lon) * DEG;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * DEG) * Math.cos(b.lat * DEG) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Points along the great circle from a to b, inclusive, by spherical
// interpolation. On an equirectangular map this is the gentle curve a flight
// path makes, not a straight line.
export function greatCircle(a: LatLon, b: LatLon, steps = 48): LatLon[] {
  const p1 = a.lat * DEG;
  const l1 = a.lon * DEG;
  const p2 = b.lat * DEG;
  const l2 = b.lon * DEG;
  const d =
    2 *
    Math.asin(
      Math.sqrt(
        Math.sin((p2 - p1) / 2) ** 2 +
          Math.cos(p1) * Math.cos(p2) * Math.sin((l2 - l1) / 2) ** 2,
      ),
    );
  if (d < 1e-6) return [a, b];
  const out: LatLon[] = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const A = Math.sin((1 - f) * d) / Math.sin(d);
    const B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(p1) * Math.cos(l1) + B * Math.cos(p2) * Math.cos(l2);
    const y = A * Math.cos(p1) * Math.sin(l1) + B * Math.cos(p2) * Math.sin(l2);
    const z = A * Math.sin(p1) + B * Math.sin(p2);
    out.push({
      lat: Math.atan2(z, Math.sqrt(x * x + y * y)) * RAD,
      lon: Math.atan2(y, x) * RAD,
    });
  }
  return out;
}

// SVG path through a list of points in map space. Starts a new subpath
// wherever the line would otherwise streak across the antimeridian.
export function pathFrom(points: LatLon[]): string {
  let d = '';
  let prev: LatLon | null = null;
  for (const p of points) {
    const [x, y] = project(p);
    const jump = prev !== null && Math.abs(p.lon - prev.lon) > 180;
    d += `${!prev || jump ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`;
    prev = p;
  }
  return d;
}

// Where the sun is directly overhead right now. Low-precision solar position
// (the usual Astronomical Almanac approximation), good to a fraction of a
// degree, which is far more than a terminator line needs.
export function subsolarPoint(date: Date): LatLon {
  const n = date.getTime() / 86400000 - 10957.5; // days since J2000.0
  const L = norm360(280.46 + 0.9856474 * n);
  const g = norm360(357.528 + 0.9856003 * n) * DEG;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * DEG;
  const eps = (23.439 - 0.0000004 * n) * DEG;
  const decl = Math.asin(Math.sin(eps) * Math.sin(lambda)) * RAD;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda)) * RAD;
  const gmst = norm360((18.697374558 + 24.06570982441908 * n) * 15);
  return { lat: decl, lon: norm180(ra - gmst) };
}

// Sun altitude above the horizon at a place, in degrees. Negative is night.
export function sunAltitude(p: LatLon, date: Date): number {
  const s = subsolarPoint(date);
  const cosz =
    Math.sin(p.lat * DEG) * Math.sin(s.lat * DEG) +
    Math.cos(p.lat * DEG) * Math.cos(s.lat * DEG) * Math.cos((p.lon - s.lon) * DEG);
  return Math.asin(Math.max(-1, Math.min(1, cosz))) * RAD;
}

// The day/night line as an open polyline in map space, plus which pole is
// dark so the caller can close it into the night hemisphere.
function terminator(date: Date): { line: string; darkPoleY: number } {
  const s = subsolarPoint(date);
  // At the equinox tan(decl) is 0 and the terminator is a meridian; nudge
  // it so the division below stays finite.
  const decl = Math.abs(s.lat) < 0.05 ? (s.lat < 0 ? -0.05 : 0.05) : s.lat;
  const tanD = Math.tan(decl * DEG);
  let d = '';
  for (let lon = -180; lon <= 180; lon += 2) {
    const lat = Math.atan(-Math.cos((lon - s.lon) * DEG) / tanD) * RAD;
    const [x, y] = project({ lat, lon });
    d += `${lon === -180 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`;
  }
  return { line: d, darkPoleY: decl > 0 ? 180 : 0 };
}

export function terminatorLine(date: Date): string {
  return terminator(date).line;
}

// The half of the world in darkness, as a closed SVG path in map space.
export function nightPath(date: Date): string {
  const { line, darkPoleY } = terminator(date);
  return `${line}L360 ${darkPoleY}L0 ${darkPoleY}Z`;
}

export interface ViewBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

// A viewBox that frames every point with some air around it, at the aspect
// ratio the container renders at, clamped to the world. The minimum width
// keeps Europe and Nepal from being cramped when all the points are close.
export function frame(points: LatLon[], aspect: number, minWidth = 100): ViewBox {
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const p of points) {
    minLon = Math.min(minLon, p.lon);
    maxLon = Math.max(maxLon, p.lon);
    minLat = Math.min(minLat, p.lat);
    maxLat = Math.max(maxLat, p.lat);
  }
  const padX = 12;
  const padTop = 16;
  const padBottom = 10;
  let x0 = minLon + 180 - padX;
  let x1 = maxLon + 180 + padX;
  let y0 = 90 - maxLat - padTop;
  let y1 = 90 - minLat + padBottom;

  if (x1 - x0 < minWidth) {
    const c = (x0 + x1) / 2;
    x0 = c - minWidth / 2;
    x1 = c + minWidth / 2;
  }

  let w = x1 - x0;
  let h = y1 - y0;
  if (w / h > aspect) {
    const nh = w / aspect;
    const c = (y0 + y1) / 2;
    y0 = c - nh / 2;
    y1 = c + nh / 2;
  } else {
    const nw = h * aspect;
    const c = (x0 + x1) / 2;
    x0 = c - nw / 2;
    x1 = c + nw / 2;
  }

  w = Math.min(360, x1 - x0);
  h = Math.min(180, y1 - y0);
  if (x0 < 0) x0 = 0;
  if (x0 + w > 360) x0 = 360 - w;
  if (y0 < 0) y0 = 0;
  if (y0 + h > 180) y0 = 180 - h;
  return { x: x0, y: y0, w, h };
}

// Position of a point inside a viewBox, as CSS percentages.
export function percentIn(p: LatLon, vb: ViewBox): { left: string; top: string } {
  const [x, y] = project(p);
  return {
    left: `${(((x - vb.x) / vb.w) * 100).toFixed(3)}%`,
    top: `${(((y - vb.y) / vb.h) * 100).toFixed(3)}%`,
  };
}
