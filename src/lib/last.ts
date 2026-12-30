// The last room this browser was in, and when. Fun writes it on every
// route change (the room being left, not the one arriving) and when the
// tab is hidden or unloaded, so the final room of a session is kept too.
// The home page reads it to offer a way back. Same `site:` prefix as the
// visited list, so the map's forget button clears it with everything
// else. Nothing here leaves the browser.

import { normalizePath } from './visited';

const KEY = 'site:last';

export interface LastRoom {
  // Normalized path, no trailing slash, query or hash.
  path: string;
  // Epoch milliseconds.
  at: number;
}

/** Remember that the visitor was in `path` just now. */
export function recordLast(path: string): void {
  if (typeof window === 'undefined') return;
  try {
    const entry: LastRoom = { path: normalizePath(path), at: Date.now() };
    window.localStorage.setItem(KEY, JSON.stringify(entry));
  } catch {
    /* private mode: the home page just will not remember */
  }
}

/** The last recorded room, or null when there is none or it is unreadable. */
export function readLast(): LastRoom | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const { path, at } = parsed as { path?: unknown; at?: unknown };
    if (typeof path !== 'string' || !path.startsWith('/')) return null;
    if (typeof at !== 'number' || !Number.isFinite(at)) return null;
    return { path: normalizePath(path), at };
  } catch {
    return null;
  }
}
