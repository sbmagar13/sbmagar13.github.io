'use client';

import { useEffect, useState } from 'react';
import shared from '@/components/Play/play.module.css';
import styles from './tools.module.css';

// "Copy" next to a value. Says what it did for a moment, then settles.
export default function Copy({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  useEffect(() => {
    if (state === 'idle') return;
    const id = window.setTimeout(() => setState('idle'), 1800);
    return () => window.clearTimeout(id);
  }, [state]);
  return (
    <button
      type="button"
      className={`${shared.btn} ${styles.copy}`}
      disabled={!text}
      aria-label={state === 'idle' ? `Copy ${label}` : undefined}
      aria-live="polite"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setState('copied');
        } catch {
          setState('failed');
        }
      }}
    >
      {state === 'copied' ? 'Copied' : state === 'failed' ? 'Could not copy' : 'Copy'}
    </button>
  );
}
