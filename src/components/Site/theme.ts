// =============================================================================
// Day / night theme. The default follows the sun at the visitor's location
// (the atlas computes the altitude once it knows roughly where they are); a
// manual toggle overrides it and is remembered in localStorage.
//
// A tiny inline script in the root layout sets a first guess from the local
// hour before paint so there is no flash; this module refines and toggles.
// =============================================================================

export type Theme = 'day' | 'night';

export const THEME_KEY = 'sb-theme';
const EVENT = 'sb-theme';

export function getTheme(): Theme {
  if (typeof document === 'undefined') return 'night';
  return document.documentElement.dataset.theme === 'day' ? 'day' : 'night';
}

export function hasOverride(): boolean {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'day' || v === 'night';
  } catch {
    return false;
  }
}

// The paper colour of each theme, for the browser chrome (address bar,
// overscroll) so it matches the page instead of the OS preference.
const PAPER: Record<Theme, string> = { day: '#f4f2ed', night: '#1b1a18' };

export function syncThemeColor(theme: Theme = getTheme()): void {
  if (typeof document === 'undefined') return;
  const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  metas.forEach((m) => {
    m.content = PAPER[theme];
  });
}

export function setTheme(theme: Theme, persist: boolean): void {
  document.documentElement.dataset.theme = theme;
  syncThemeColor(theme);
  if (persist) {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* private mode: the choice just will not stick */
    }
  }
  window.dispatchEvent(new CustomEvent(EVENT));
}

export function clearOverride(): void {
  try {
    localStorage.removeItem(THEME_KEY);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent(EVENT));
}

// Civil twilight (sun 6 degrees below the horizon) is where it stops feeling
// like day, so that is the threshold rather than the geometric horizon.
export function themeForSun(altitudeDeg: number): Theme {
  return altitudeDeg > -6 ? 'day' : 'night';
}

export function applyAutoTheme(altitudeDeg: number): void {
  if (hasOverride()) return;
  const next = themeForSun(altitudeDeg);
  if (next !== getTheme()) setTheme(next, false);
}

export function onThemeChange(fn: () => void): () => void {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}
