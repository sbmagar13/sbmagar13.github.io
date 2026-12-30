'use client';

import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { unlockDiscovery } from '@/lib/discoveries';
import { clearOverride, getTheme, hasOverride, onThemeChange, setTheme, syncThemeColor, type Theme } from './theme';
import styles from './site.module.css';

// One button: shows the sun by night and the moon by day, meaning "switch to
// the other one". Stays unlabeled visually; the accessible name says it all.
export function ThemeToggle() {
  const [theme, setThemeState] = useState<Theme>('night');
  useEffect(() => {
    setThemeState(getTheme());
    syncThemeColor();
    return onThemeChange(() => setThemeState(getTheme()));
  }, []);
  const next: Theme = theme === 'day' ? 'night' : 'day';
  // Ten toggles inside ten seconds is a stamp, not a bug report.
  const clicks = useRef<number[]>([]);
  const onClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    const root = document.documentElement;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (typeof document.startViewTransition === 'function' && !reduced && !root.classList.contains('vt')) {
      // The new theme spreads out from the button, far enough to cover the
      // farthest corner, then the helper classes come off.
      const r = e.currentTarget.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
      root.style.setProperty('--vt-x', `${x}px`);
      root.style.setProperty('--vt-y', `${y}px`);
      root.style.setProperty('--vt-r', `${Math.ceil(radius)}px`);
      root.classList.add('theme-vt', 'vt');
      const vt = document.startViewTransition(() => setTheme(next, true));
      vt.finished.finally(() => root.classList.remove('theme-vt', 'vt'));
    } else {
      setTheme(next, true);
    }
    const now = Date.now();
    clicks.current = [...clicks.current.filter((t) => now - t < 10_000), now];
    if (clicks.current.length >= 10) unlockDiscovery('flicker');
  };
  return (
    <button
      type="button"
      className={styles.toggle}
      onClick={onClick}
      aria-label={next === 'night' ? 'Switch to night' : 'Switch to day'}
      title={next === 'night' ? 'Switch to night' : 'Switch to day'}
    >
      {/* Both icons stay in the button; the one for the other theme turns
          and shrinks away, so the switch reads as a turn, not a swap. */}
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden className={styles.toggleIcon} data-off={next === 'night' ? undefined : ''}>
        <path
          d="M10.5 2.3A6 6 0 1 0 13.7 10a4.8 4.8 0 0 1-3.2-7.7Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </svg>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden className={styles.toggleIcon} data-off={next === 'night' ? '' : undefined}>
        <circle cx="8" cy="8" r="3" fill="none" stroke="currentColor" strokeWidth="1.4" />
        <path
          d="M8 1.2v1.8M8 13v1.8M1.2 8H3M13 8h1.8M3.2 3.2l1.3 1.3M11.5 11.5l1.3 1.3M3.2 12.8l1.3-1.3M11.5 4.5l1.3-1.3"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
    </button>
  );
}

// Footer line that only appears once the visitor has overridden the sun.
export function FollowSun() {
  const [overridden, setOverridden] = useState(false);
  useEffect(() => {
    setOverridden(hasOverride());
    return onThemeChange(() => setOverridden(hasOverride()));
  }, []);
  if (!overridden) {
    return <span>Light by day and dark by night, by the sun where you are.</span>;
  }
  return (
    <span>
      You picked this theme.{' '}
      <button type="button" className={styles.linkButton} onClick={clearOverride}>
        Follow the sun again
      </button>
      .
    </span>
  );
}
