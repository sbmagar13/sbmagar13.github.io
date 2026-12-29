// Which rooms of this site the browser has been in. Fun records the path on
// every route change; the map at /map reads the list and inks the rooms.
// Paths are stored without trailing slash, query or hash, and the root
// stays "/". Nothing here leaves the browser.

const KEY = 'site:visited';
const EVENT = 'site:visited';
const MAX = 400;

export function normalizePath(p: string): string {
  let s = p.split(/[?#]/)[0] || '/';
  if (s.length > 1) s = s.replace(/\/+$/, '');
  return s || '/';
}

function read(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function write(list: string[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list.slice(-MAX)));
  } catch {
    /* private mode: the map just will not remember */
  }
}

/** Every path this browser has opened, oldest first. */
export function getVisited(): string[] {
  return read();
}

/** Record a visit. Returns true when the room was new. */
export function recordVisit(path: string): boolean {
  if (typeof window === 'undefined') return false;
  const p = normalizePath(path);
  const list = read();
  if (list.includes(p)) return false;
  write([...list, p]);
  window.dispatchEvent(new CustomEvent(EVENT));
  return true;
}

/** Hear about new rooms. Returns the unsubscribe. */
export function onVisited(fn: () => void): () => void {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}

// Every key this site writes starts with one of these. Nothing else in
// localStorage is touched, in case the visitor keeps something there.
const OURS = ['play:', 'learn:', 'site:', 'sb_', 'sb-', 'vim-dojo-', 'vimsurf-'];

/** Keys this site has written, as of now. */
export function ourKeys(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && OURS.some((pre) => k.startsWith(pre))) keys.push(k);
    }
    return keys.sort();
  } catch {
    return [];
  }
}

/** Forget everything: stamps, scores, streaks, visited rooms, the theme
 *  override. Returns the keys that were removed. */
export function forgetEverything(): string[] {
  const keys = ourKeys();
  try {
    keys.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent(EVENT));
  return keys;
}
