'use client';

import { useEffect, useState } from 'react';
import { OPEN_EVENT } from './Palette';
import styles from './palette.module.css';

// The visible way in, for people who do not press Cmd K on principle, and
// for phones. Shows the right modifier for the machine once it knows it.
export default function PaletteButton() {
  const [mod, setMod] = useState<string | null>(null);
  useEffect(() => {
    const mac = /Mac|iPhone|iPad|iPod/.test(navigator.platform) || /Mac OS X/.test(navigator.userAgent);
    setMod(mac ? '⌘K' : 'Ctrl K');
  }, []);
  return (
    <button
      type="button"
      className={`${styles.navButton} nav-search`}
      onClick={() => window.dispatchEvent(new CustomEvent(OPEN_EVENT))}
      aria-label="Search this site"
      title="Search this site"
    >
      <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden>
        <circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.4" />
        <path d="M10.4 10.4 14 14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
      <span className={styles.navLabel}>Search</span>
      <kbd className={styles.navKbd} aria-hidden={!mod}>
        {mod ?? ''}
      </kbd>
    </button>
  );
}
