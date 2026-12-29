// What the rest of the page needs to know about the model: is it down, and
// since when. The system publishes; the outage wrapper subscribes.

import { useSyncExternalStore } from 'react';

export interface Outage {
  down: boolean;
  sinceMs: number;
  incident: number;
  // The visitor has pressed at least one control.
  touched: boolean;
}

const INITIAL: Outage = { down: false, sinceMs: 0, incident: 0, touched: false };
let state: Outage = INITIAL;
const listeners = new Set<() => void>();

export function publishOutage(next: Outage) {
  if (
    next.down === state.down &&
    next.incident === state.incident &&
    next.touched === state.touched &&
    Math.abs(next.sinceMs - state.sinceMs) < 400
  ) {
    return;
  }
  state = next;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useOutage(): Outage {
  return useSyncExternalStore(subscribe, () => state, () => INITIAL);
}

// Lets the outage banner restore the system without owning it.
let restoreFn: (() => void) | null = null;
export function registerRestore(fn: (() => void) | null) {
  restoreFn = fn;
}
export function requestRestore() {
  restoreFn?.();
}
