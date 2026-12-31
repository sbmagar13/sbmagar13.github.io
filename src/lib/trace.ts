// =============================================================================
// /trace: reading the path a request took from the headers Fastly and GitHub
// Pages put on the response. Pure functions, no DOM, no React, so the page
// and the tests share one parser.
//
// GitHub Pages sits behind Fastly. A same-origin fetch exposes every response
// header, and Fastly names the cache node that answered (x-served-by), says
// whether it had a copy (x-cache), how old the copy was (age) and how long it
// spent on the request (x-timer). GitHub adds its own edge region and a
// request id. None of this costs anything beyond the one HEAD the page makes.
// =============================================================================

export interface LatLon {
  lat: number;
  lon: number;
}

// A Fastly point of presence. The code is the IATA-style token at the end
// of x-served-by; the city and the position come from the table below, and
// an unknown code keeps the code as its city with no position.
export interface Pop {
  code: string;
  city: string;
  country: string;
  pos: LatLon | null;
  known: boolean;
  // The whole x-served-by token, e.g. cache-bom-vanm7210025-BOM.
  raw: string;
}

// GitHub's own edge behind Fastly, named as an Azure region.
export interface GithubRegion {
  name: string;
  city: string;
  pos: LatLon | null;
  known: boolean;
}

export type CacheState = 'hit' | 'miss' | 'pass' | 'unknown';

export interface Edge {
  // True when the response carries any sign of Fastly at all.
  present: boolean;
  pop: Pop | null;
  shield: Pop | null;
  cache: CacheState;
  hits: number | null;
  age: number | null;
  // VE from x-timer: milliseconds the edge spent on the request.
  edgeMs: number | null;
  githubRegion: GithubRegion | null;
  fastlyId: string | null;
  githubId: string | null;
  viaVarnish: boolean;
  server: string | null;
}

type PopRow = [city: string, country: string, lat: number, lon: number];

// Fastly POP codes to city, country and an approximate position (about a
// tenth of a degree, which is the airport, not the building).
export const POPS: Record<string, PopRow> = {
  // Europe
  AMS: ['Amsterdam', 'Netherlands', 52.3, 4.8],
  ARN: ['Stockholm', 'Sweden', 59.6, 17.9],
  ATH: ['Athens', 'Greece', 37.9, 23.9],
  BRU: ['Brussels', 'Belgium', 50.9, 4.5],
  BUD: ['Budapest', 'Hungary', 47.4, 19.3],
  CDG: ['Paris', 'France', 49.0, 2.5],
  CPH: ['Copenhagen', 'Denmark', 55.6, 12.7],
  DUB: ['Dublin', 'Ireland', 53.4, -6.3],
  FRA: ['Frankfurt', 'Germany', 50.0, 8.6],
  HEL: ['Helsinki', 'Finland', 60.3, 25.0],
  LCY: ['London', 'United Kingdom', 51.5, 0.1],
  LHR: ['London', 'United Kingdom', 51.5, -0.5],
  LON: ['London', 'United Kingdom', 51.5, -0.1],
  LIN: ['Milan', 'Italy', 45.4, 9.3],
  LIS: ['Lisbon', 'Portugal', 38.8, -9.1],
  MAD: ['Madrid', 'Spain', 40.5, -3.6],
  MAN: ['Manchester', 'United Kingdom', 53.4, -2.3],
  MIL: ['Milan', 'Italy', 45.5, 9.2],
  MUC: ['Munich', 'Germany', 48.4, 11.8],
  MXP: ['Milan', 'Italy', 45.6, 8.7],
  OSL: ['Oslo', 'Norway', 60.2, 11.1],
  OTP: ['Bucharest', 'Romania', 44.6, 26.1],
  PRG: ['Prague', 'Czechia', 50.1, 14.3],
  SOF: ['Sofia', 'Bulgaria', 42.7, 23.4],
  VIE: ['Vienna', 'Austria', 48.1, 16.6],
  WAW: ['Warsaw', 'Poland', 52.2, 20.9],
  ZRH: ['Zurich', 'Switzerland', 47.5, 8.6],

  // North America
  ANC: ['Anchorage', 'United States', 61.2, -150.0],
  ATL: ['Atlanta', 'United States', 33.6, -84.4],
  BOS: ['Boston', 'United States', 42.4, -71.0],
  BUR: ['Los Angeles', 'United States', 34.2, -118.4],
  BWI: ['Ashburn', 'United States', 39.0, -77.5],
  CHI: ['Chicago', 'United States', 41.9, -87.6],
  DAL: ['Dallas', 'United States', 32.8, -96.9],
  DCA: ['Ashburn', 'United States', 39.0, -77.5],
  DEN: ['Denver', 'United States', 39.9, -104.7],
  DFW: ['Dallas', 'United States', 32.9, -97.0],
  EWR: ['Newark', 'United States', 40.7, -74.2],
  HNL: ['Honolulu', 'United States', 21.3, -157.9],
  IAD: ['Ashburn', 'United States', 39.0, -77.5],
  IAH: ['Houston', 'United States', 30.0, -95.3],
  LAX: ['Los Angeles', 'United States', 33.9, -118.4],
  MDW: ['Chicago', 'United States', 41.8, -87.8],
  MIA: ['Miami', 'United States', 25.8, -80.3],
  MSP: ['Minneapolis', 'United States', 44.9, -93.2],
  ORD: ['Chicago', 'United States', 42.0, -87.9],
  PAO: ['Palo Alto', 'United States', 37.4, -122.1],
  PDX: ['Portland', 'United States', 45.6, -122.6],
  PHX: ['Phoenix', 'United States', 33.4, -112.0],
  SEA: ['Seattle', 'United States', 47.4, -122.3],
  SJC: ['San Jose', 'United States', 37.4, -121.9],
  SNA: ['Los Angeles', 'United States', 33.7, -117.9],
  STL: ['St. Louis', 'United States', 38.7, -90.4],
  YUL: ['Montreal', 'Canada', 45.5, -73.7],
  YVR: ['Vancouver', 'Canada', 49.2, -123.2],
  YYC: ['Calgary', 'Canada', 51.1, -114.0],
  YYZ: ['Toronto', 'Canada', 43.7, -79.6],
  GDL: ['Guadalajara', 'Mexico', 20.5, -103.3],
  MEX: ['Mexico City', 'Mexico', 19.4, -99.1],
  MTY: ['Monterrey', 'Mexico', 25.8, -100.1],
  QRO: ['Queretaro', 'Mexico', 20.6, -100.2],

  // South America
  BOG: ['Bogota', 'Colombia', 4.7, -74.1],
  CWB: ['Curitiba', 'Brazil', -25.5, -49.2],
  EZE: ['Buenos Aires', 'Argentina', -34.8, -58.5],
  FOR: ['Fortaleza', 'Brazil', -3.8, -38.5],
  GIG: ['Rio de Janeiro', 'Brazil', -22.8, -43.2],
  GRU: ['Sao Paulo', 'Brazil', -23.4, -46.5],
  LIM: ['Lima', 'Peru', -12.0, -77.1],
  SCL: ['Santiago', 'Chile', -33.4, -70.8],

  // Middle East and Africa
  ACC: ['Accra', 'Ghana', 5.6, -0.2],
  CAI: ['Cairo', 'Egypt', 30.1, 31.4],
  CPT: ['Cape Town', 'South Africa', -34.0, 18.6],
  DXB: ['Dubai', 'United Arab Emirates', 25.3, 55.4],
  FJR: ['Fujairah', 'United Arab Emirates', 25.1, 56.3],
  JNB: ['Johannesburg', 'South Africa', -26.1, 28.2],
  LOS: ['Lagos', 'Nigeria', 6.6, 3.3],
  NBO: ['Nairobi', 'Kenya', -1.3, 36.9],
  TLV: ['Tel Aviv', 'Israel', 32.0, 34.9],

  // South Asia
  BLR: ['Bengaluru', 'India', 13.2, 77.7],
  BOM: ['Mumbai', 'India', 19.1, 72.9],
  CCU: ['Kolkata', 'India', 22.7, 88.4],
  DEL: ['Delhi', 'India', 28.6, 77.1],
  HYD: ['Hyderabad', 'India', 17.2, 78.4],
  MAA: ['Chennai', 'India', 13.0, 80.2],

  // East and Southeast Asia
  BKK: ['Bangkok', 'Thailand', 13.7, 100.8],
  CGK: ['Jakarta', 'Indonesia', -6.1, 106.7],
  HKG: ['Hong Kong', 'Hong Kong', 22.3, 113.9],
  HND: ['Tokyo', 'Japan', 35.6, 139.8],
  ICN: ['Seoul', 'South Korea', 37.5, 126.4],
  ITM: ['Osaka', 'Japan', 34.8, 135.4],
  KIX: ['Osaka', 'Japan', 34.4, 135.2],
  KUL: ['Kuala Lumpur', 'Malaysia', 2.7, 101.7],
  MNL: ['Manila', 'Philippines', 14.5, 121.0],
  NRT: ['Tokyo', 'Japan', 35.8, 140.4],
  OSA: ['Osaka', 'Japan', 34.7, 135.5],
  QPG: ['Singapore', 'Singapore', 1.4, 103.9],
  SIN: ['Singapore', 'Singapore', 1.4, 103.9],
  TPE: ['Taipei', 'Taiwan', 25.1, 121.2],
  TYO: ['Tokyo', 'Japan', 35.7, 139.7],

  // Oceania
  ADL: ['Adelaide', 'Australia', -34.9, 138.5],
  AKL: ['Auckland', 'New Zealand', -37.0, 174.8],
  BNE: ['Brisbane', 'Australia', -27.4, 153.1],
  MEL: ['Melbourne', 'Australia', -37.7, 144.8],
  PER: ['Perth', 'Australia', -31.9, 115.9],
  SYD: ['Sydney', 'Australia', -33.9, 151.2],
};

type RegionRow = [city: string, lat: number, lon: number];

// Azure region names, as x-github-edge-region reports them, to the city
// the region is in (or the nearest one with a name).
export const AZURE_REGIONS: Record<string, RegionRow> = {
  centralindia: ['Pune', 18.5, 73.9],
  southindia: ['Chennai', 13.1, 80.3],
  westindia: ['Mumbai', 19.1, 72.9],
  eastus: ['Virginia', 37.4, -79.4],
  eastus2: ['Virginia', 36.7, -78.4],
  centralus: ['Iowa', 41.6, -93.6],
  westus: ['California', 37.8, -122.4],
  westus2: ['Washington state', 47.2, -119.9],
  westeurope: ['Netherlands', 52.4, 4.9],
  northeurope: ['Ireland', 53.3, -6.3],
  uksouth: ['London', 51.5, -0.1],
  francecentral: ['Paris', 48.9, 2.4],
  germanywestcentral: ['Frankfurt', 50.1, 8.7],
  swedencentral: ['Gavle', 60.7, 17.1],
  norwayeast: ['Oslo', 59.9, 10.8],
  switzerlandnorth: ['Zurich', 47.4, 8.5],
  southeastasia: ['Singapore', 1.4, 103.8],
  eastasia: ['Hong Kong', 22.3, 114.2],
  japaneast: ['Tokyo', 35.7, 139.7],
  koreacentral: ['Seoul', 37.6, 127.0],
  australiaeast: ['Sydney', -33.9, 151.2],
  brazilsouth: ['Sao Paulo', -23.5, -46.6],
  canadacentral: ['Toronto', 43.7, -79.4],
  southafricanorth: ['Johannesburg', -26.2, 28.0],
  uaenorth: ['Dubai', 25.2, 55.3],
};

// --- the pieces -----------------------------------------------------------------

function list(value: string | null): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

// `cache-bom-vanm7210025-BOM` names the node; the code is its last token.
export function popFromToken(token: string): Pop {
  const parts = token.trim().split('-');
  const code = (parts[parts.length - 1] || token.trim()).toUpperCase();
  const row = POPS[code];
  if (!row) return { code, city: code, country: '', pos: null, known: false, raw: token.trim() };
  return { code, city: row[0], country: row[1], pos: { lat: row[2], lon: row[3] }, known: true, raw: token.trim() };
}

export function regionFromName(name: string): GithubRegion {
  const key = name.trim().toLowerCase();
  const row = AZURE_REGIONS[key];
  if (!row) return { name: key, city: key, pos: null, known: false };
  return { name: key, city: row[0], pos: { lat: row[1], lon: row[2] }, known: true };
}

function cacheWord(value: string | undefined): CacheState {
  if (!value) return 'unknown';
  const v = value.trim().toUpperCase();
  if (v.startsWith('HIT')) return 'hit';
  if (v.startsWith('MISS')) return 'miss';
  if (v.startsWith('PASS')) return 'pass';
  return 'unknown';
}

function int(value: string | undefined | null): number | null {
  if (value === undefined || value === null) return null;
  const n = parseInt(value.trim(), 10);
  return Number.isFinite(n) ? n : null;
}

// `S1798682891.429478,VS0,VE399`: VE is the edge's time on the request.
export function parseTimer(value: string | null): number | null {
  if (!value) return null;
  const m = /VE(\d+)/.exec(value);
  return m ? parseInt(m[1], 10) : null;
}

export function parseEdge(get: (name: string) => string | null): Edge {
  const served = list(get('x-served-by'));
  // With shielding the last node is the one nearest the visitor and the
  // earlier one is the shield between it and the origin.
  const pop = served.length ? popFromToken(served[served.length - 1]) : null;
  const shield = served.length > 1 ? popFromToken(served[served.length - 2]) : null;

  const caches = list(get('x-cache'));
  const cache = cacheWord(caches[caches.length - 1]);
  const hitsList = list(get('x-cache-hits'));
  const hits = int(hitsList[hitsList.length - 1]);

  const via = get('via');
  const viaVarnish = Boolean(via && /varnish/i.test(via));
  const regionName = get('x-github-edge-region');
  const githubRegion = regionName && regionName.trim() ? regionFromName(regionName) : null;
  const fastlyId = (get('x-fastly-request-id') || '').trim() || null;
  const githubId = (get('x-github-request-id') || '').trim() || null;
  const server = (get('server') || '').trim() || null;

  return {
    present: pop !== null || viaVarnish || cache !== 'unknown' || fastlyId !== null,
    pop,
    shield,
    cache,
    hits,
    age: int(get('age')),
    edgeMs: parseTimer(get('x-timer')),
    githubRegion,
    fastlyId,
    githubId,
    viaVarnish,
    server,
  };
}

// --- distances ------------------------------------------------------------------

// Light in glass covers about 200,000 km a second, so a kilometre is five
// microseconds and 200 km is a millisecond. One way.
export const FIBRE_KM_PER_MS = 200;

export function lightMs(km: number): number {
  return km / FIBRE_KM_PER_MS;
}

// Rounded to what a great-circle distance from a time zone deserves.
export function roundKm(km: number): number {
  if (km >= 1000) return Math.round(km / 100) * 100;
  if (km >= 100) return Math.round(km / 10) * 10;
  return Math.round(km);
}

// --- formatters -----------------------------------------------------------------

const GROUPED = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function fmtKm(km: number): string {
  return `${GROUPED.format(roundKm(km))} km`;
}

export function fmtMs(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return 'not available';
  if (v < 1) return 'under 1 ms';
  if (v < 10) return `${Number.isInteger(v) ? v : v.toFixed(1)} ms`;
  if (v < 1000) return `${Math.round(v)} ms`;
  return `${(v / 1000).toFixed(v < 10_000 ? 2 : 1)} s`;
}

// How long a cached copy has been sitting at the edge.
export function fmtAge(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return 'age not given';
  if (seconds < 1) return 'just fetched';
  if (seconds < 60) return `${Math.round(seconds)} s old`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min old`;
  if (seconds < 86_400) {
    const h = Math.floor(seconds / 3600);
    const m = Math.round((seconds % 3600) / 60);
    return m ? `${h} h ${m} min old` : `${h} h old`;
  }
  const d = Math.round(seconds / 86_400);
  return `${d} ${d === 1 ? 'day' : 'days'} old`;
}

export function fmtBytes(n: number | null): string {
  if (n === null || !Number.isFinite(n) || n < 0) return 'not available';
  if (n === 0) return '0 B';
  if (n < 1000) return `${Math.round(n)} B`;
  if (n < 100_000) return `${(n / 1000).toFixed(1)} kB`;
  if (n < 1_000_000) return `${Math.round(n / 1000)} kB`;
  return `${(n / 1_000_000).toFixed(2)} MB`;
}

export function protocolLabel(p: string | null | undefined): string {
  if (!p) return 'not disclosed';
  const known: Record<string, string> = {
    h3: 'HTTP/3',
    h2: 'HTTP/2',
    'http/1.1': 'HTTP/1.1',
    'http/1.0': 'HTTP/1.0',
  };
  if (known[p]) return known[p];
  if (p.startsWith('h3')) return 'HTTP/3';
  return p;
}

// The sentence the cache state deserves, for the origin row.
export function originSentence(e: Edge): string {
  switch (e.cache) {
    case 'hit':
      return `The origin was not asked; your copy was ${fmtAge(e.age)} at the edge${
        e.hits !== null && e.hits > 0 ? ` and had been served ${e.hits} ${e.hits === 1 ? 'time' : 'times'} from there` : ''
      }.`;
    case 'miss':
      return `The edge asked GitHub for it and waited ${e.edgeMs === null ? 'an unrecorded time' : fmtMs(e.edgeMs)} for the answer.`;
    case 'pass':
      return 'The edge passed the request straight through to GitHub without looking in its cache.';
    default:
      return 'The edge did not say whether it asked the origin.';
  }
}

// A round axis maximum for a waterfall: 10, 20, 50, 100, 200, 500 and so on.
export function niceMax(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return 100;
  const mag = 10 ** Math.floor(Math.log10(v));
  for (const k of [1, 2, 5, 10]) {
    if (v <= k * mag) return k * mag;
  }
  return 10 * mag;
}
