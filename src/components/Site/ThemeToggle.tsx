'use client';

import { useEffect, useRef, useState } from 'react';
import { unlockDiscovery } from '@/lib/discoveries';
import { clearOverride, getTheme, hasOverride, onThemeChange, setTheme, type Theme } from './theme';
import styles from './site.module.css';

// One button: shows the sun by night and the moon by day, meaning "switch to
// the other one". Stays unlabeled visually; the accessible name says it all.
export function ThemeToggle() {
  const [theme, setThemeState] = useState<Theme>('night');
  useEffect(() => {
    setThemeState(getTheme());
    return onThemeChange(() => setThemeState(getTheme()));
  }, []);
  const next: Theme = theme === 'day' ? 'night' : 'day';
  // Ten toggles inside ten seconds is a stamp, not a bug report.
  const clicks = useRef<number[]>([]);
  const onClick = () => {
    setTheme(next, true);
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
      {next === 'night' ? (
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
          <path
            d="M10.5 2.3A6 6 0 1 0 13.7 10a4.8 4.8 0 0 1-3.2-7.7Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
          <circle cx="8" cy="8" r="3" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path
            d="M8 1.2v1.8M8 13v1.8M1.2 8H3M13 8h1.8M3.2 3.2l1.3 1.3M11.5 11.5l1.3 1.3M3.2 12.8l1.3-1.3M11.5 4.5l1.3-1.3"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
      )}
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
