'use client';

// "Share the image": draws the visitor's pull of sagar:latest as a paper
// card and hands the PNG to the share sheet where files can be shared,
// otherwise saves it. Drawing happens on the click, never before, and the
// pulled list is read then, so the card is always the current one.

import { useEffect, useRef, useState } from 'react';
import { IMAGE_NAME, LAYER_COUNT, pulledLayers } from '@/lib/image';
import { meCardBlob, meCardLines } from './meCard';
import styles from './me.module.css';

type State = 'idle' | 'shared' | 'saved' | 'failed';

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

export default function ShareMe() {
  const [state, setState] = useState<State>('idle');
  const busy = useRef(false);
  useEffect(() => {
    if (state === 'idle') return;
    const id = window.setTimeout(() => setState('idle'), 1800);
    return () => window.clearTimeout(id);
  }, [state]);

  const caption =
    state === 'shared' ? 'Shared' : state === 'saved' ? 'Saved' : state === 'failed' ? 'Could not share' : 'Share the image';

  const run = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const pulled = pulledLayers();
      const blob = await meCardBlob(pulled);
      const name = `sagar-latest-${pulled.length}-of-${LAYER_COUNT}.png`;
      const text = `${IMAGE_NAME}, ${meCardLines(pulled).count.toLowerCase()}. sagarbudhathoki.com/me`;
      const file = typeof File === 'function' ? new File([blob], name, { type: 'image/png' }) : null;
      const nav = navigator;
      if (file && typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] })) {
        try {
          await nav.share({ files: [file], title: IMAGE_NAME, text });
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
    <button type="button" className={styles.share} onClick={run} aria-live="polite">
      {caption}
    </button>
  );
}
