// =============================================================================
// Shared, browser-side facts about the visitor: roughly where they are (from
// the clock's time zone) and the measured round trip to each AWS region.
//
// One store, measured once, read by the atlas, the system model and the
// theme. Nothing leaves the page except the ping requests to the public AWS
// health endpoints.
// =============================================================================

import { useSyncExternalStore } from 'react';
import { locateByTimeZone, type Located } from '@/components/Atlas/tz';
import { measureRegion, type Ping } from '@/components/Atlas/ping';

export const REGION_IDS = ['eu-north-1', 'eu-west-1', 'eu-central-1'] as const;
export type RegionId = (typeof REGION_IDS)[number];

export interface LatencyState {
  pings: Record<RegionId, Ping>;
  measuredAt: Date | null;
  run: number;
}

type Listener = () => void;

function idlePings(status: Ping['status']): Record<RegionId, Ping> {
  return Object.fromEntries(REGION_IDS.map((r) => [r, { status, ms: null }])) as Record<RegionId, Ping>;
}

// --- visitor location ---------------------------------------------------------

let located: Located | null = null;
const visitorListeners = new Set<Listener>();

function emitVisitor() {
  visitorListeners.forEach((l) => l());
}

export function getVisitor(): Located | null {
  if (located === null && typeof window !== 'undefined') {
    located = locateByTimeZone();
  }
  return located;
}

function subscribeVisitor(l: Listener) {
  visitorListeners.add(l);
  // Resolve on first subscription, after hydration.
  if (located === null) {
    getVisitor();
    queueMicrotask(emitVisitor);
  }
  return () => {
    visitorListeners.delete(l);
  };
}

export function useVisitor(): Located | null {
  return useSyncExternalStore(subscribeVisitor, getVisitor, () => null);
}

// --- latency ------------------------------------------------------------------

let latency: LatencyState = { pings: idlePings('idle'), measuredAt: null, run: 0 };
const latencyListeners = new Set<Listener>();
let controller: AbortController | null = null;
let started = false;

function setLatency(next: LatencyState) {
  latency = next;
  latencyListeners.forEach((l) => l());
}

function measureAll() {
  controller?.abort();
  const ctrl = new AbortController();
  controller = ctrl;
  setLatency({ pings: idlePings('measuring'), measuredAt: null, run: latency.run + 1 });
  Promise.all(
    REGION_IDS.map(async (r) => {
      const ms = await measureRegion(r, ctrl.signal);
      if (ctrl.signal.aborted) return;
      setLatency({
        ...latency,
        pings: { ...latency.pings, [r]: ms === null ? { status: 'blocked', ms: null } : { status: 'ok', ms } },
      });
    }),
  ).then(() => {
    if (!ctrl.signal.aborted) setLatency({ ...latency, measuredAt: new Date() });
  });
}

export function measureAgain() {
  measureAll();
}

function subscribeLatency(l: Listener) {
  latencyListeners.add(l);
  if (!started) {
    started = true;
    // Let the page settle for a beat before the first measurement.
    setTimeout(measureAll, 300);
  }
  return () => {
    latencyListeners.delete(l);
  };
}

const SERVER_LATENCY: LatencyState = { pings: idlePings('idle'), measuredAt: null, run: 0 };

export function useLatency(): LatencyState {
  return useSyncExternalStore(
    subscribeLatency,
    () => latency,
    () => SERVER_LATENCY,
  );
}

// --- small formatters shared by the instruments -------------------------------

export function clock(date: Date, timeZone?: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone,
    }).format(date);
  } catch {
    return '';
  }
}

export function hourIn(date: Date, timeZone: string): number {
  try {
    return Number(
      new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(date),
    );
  } catch {
    return 12;
  }
}

export const HOME_ZONE = 'Asia/Kathmandu';

export function homeAsleep(date: Date): boolean {
  const h = hourIn(date, HOME_ZONE);
  return h < 7 || h >= 23;
}
