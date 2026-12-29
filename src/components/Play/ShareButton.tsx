'use client';

import { useEffect, useState } from 'react';
import { shareText } from './lib';
import styles from './play.module.css';

// "Copy result" that reports what it did, then settles back.
export default function ShareButton({
  text,
  title,
  label = 'Copy result',
  onShare,
}: {
  text: string;
  title?: string;
  label?: string;
  // Called once the text has actually gone somewhere (clipboard or share sheet).
  onShare?: () => void;
}) {
  const [state, setState] = useState<'idle' | 'copied' | 'shared' | 'failed'>('idle');
  useEffect(() => {
    if (state === 'idle') return;
    const id = window.setTimeout(() => setState('idle'), 1800);
    return () => window.clearTimeout(id);
  }, [state]);
  const caption =
    state === 'copied' ? 'Copied' : state === 'shared' ? 'Shared' : state === 'failed' ? 'Could not copy' : label;
  return (
    <button
      type="button"
      className={styles.btn}
      onClick={async () => {
        const result = await shareText(text, title);
        setState(result);
        if (result !== 'failed') onShare?.();
      }}
      aria-live="polite"
    >
      {caption}
    </button>
  );
}
