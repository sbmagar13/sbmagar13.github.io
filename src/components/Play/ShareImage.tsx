'use client';

import { useEffect, useRef, useState } from 'react';
import { cardBlob } from './card';
import styles from './play.module.css';

type State = 'idle' | 'shared' | 'saved' | 'failed';

// "29 Dec 2026" to "29-dec-2026", for the file name.
function fileStamp(label: string): string {
  const s = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s || 'today';
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Safari wants the URL alive until the save has started.
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// "Share as image": draws the result as a paper card and hands the PNG to
// the share sheet where files can be shared, otherwise saves it. Drawing
// happens on the click, never before.
export default function ShareImage({
  slug,
  title,
  label,
  grid,
  lines,
}: {
  slug: string;
  title: string;
  label: string;
  grid: string;
  lines: string[];
}) {
  const [state, setState] = useState<State>('idle');
  const busy = useRef(false);
  useEffect(() => {
    if (state === 'idle') return;
    const id = window.setTimeout(() => setState('idle'), 1800);
    return () => window.clearTimeout(id);
  }, [state]);

  const caption =
    state === 'shared' ? 'Shared' : state === 'saved' ? 'Saved' : state === 'failed' ? 'Could not share' : 'Share as image';

  const run = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const blob = await cardBlob({ slug, title, label, grid, lines });
      const name = `sagarbudhathoki-${slug}-${fileStamp(label)}.png`;
      const text = `${title}, ${label}: ${grid} ${lines.join(', ')}`;
      const file = typeof File === 'function' ? new File([blob], name, { type: 'image/png' }) : null;
      const nav = navigator;
      if (file && typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] })) {
        try {
          await nav.share({ files: [file], title, text });
          setState('shared');
        } catch (err) {
          // Closing the sheet is not a failure.
          setState(err instanceof Error && err.name === 'AbortError' ? 'idle' : 'failed');
        }
        return;
      }
      download(blob, name);
      setState('saved');
    } catch {
      setState('failed');
    } finally {
      busy.current = false;
    }
  };

  return (
    <button type="button" className={styles.btn} onClick={run} aria-live="polite">
      {caption}
    </button>
  );
}
