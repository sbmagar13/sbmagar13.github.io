'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import Link from '@/components/Site/Link';
import { onDiscovery, type Discovery } from '@/lib/discoveries';
import { IMAGE_REPO, LAYER_COUNT, digestFor, imageProgress, nextLayer, onPull, type Layer } from '@/lib/image';
import styles from './fun.module.css';

// How long a toast stays, and how long it takes to leave. The ink line along
// the bottom drains over the life; the exit starts EXIT before the end so
// the card has faded, not been cut, when the queue moves on. A layer has a
// paragraph to read, so it stays longer than a stamp.
const STAMP_LIFE = 5600;
const LAYER_LIFE = 9200;
const EXIT = 220;

// The pull plays out in the card: downloading, extracting, complete.
const DOWNLOAD_MS = 520;
const EXTRACT_MS = 380;

type Item = { kind: 'stamp'; key: string; stamp: Discovery } | { kind: 'layer'; key: string; layer: Layer };

// A small card in the corner when a stamp is found or a layer of the image
// is pulled. One at a time; a queue behind it, so taking the home page down
// shows the stamp, then the incident layer it pulled.
export default function Toast() {
  const [queue, setQueue] = useState<Item[]>([]);
  const [leavingKey, setLeavingKey] = useState<string | null>(null);
  const exitTimer = useRef<number | null>(null);
  useEffect(() => onDiscovery((d) => setQueue((q) => [...q, { kind: 'stamp', key: `stamp:${d.id}`, stamp: d }])), []);
  useEffect(() => onPull((l) => setQueue((q) => [...q, { kind: 'layer', key: `layer:${l.id}`, layer: l }])), []);

  const current = queue[0] ?? null;
  const leaving = current !== null && leavingKey === current.key;
  const life = current?.kind === 'layer' ? LAYER_LIFE : STAMP_LIFE;

  useEffect(() => {
    if (!current) return;
    const a = window.setTimeout(() => setLeavingKey(current.key), life - EXIT);
    const b = window.setTimeout(() => setQueue((q) => q.slice(1)), life);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
      if (exitTimer.current !== null) {
        window.clearTimeout(exitTimer.current);
        exitTimer.current = null;
      }
    };
  }, [current, life]);

  // Dismissed by hand: play the exit, then drop the card.
  const dismiss = () => {
    if (!current || leaving) return;
    setLeavingKey(current.key);
    exitTimer.current = window.setTimeout(() => setQueue((q) => q.slice(1)), EXIT);
  };

  return (
    <div className={styles.toastHost} role="status" aria-live="polite">
      {current ? (
        <div
          key={current.key}
          className={styles.toast}
          data-leaving={leaving ? '' : undefined}
          data-kind={current.kind}
          style={{ '--life': `${life}ms` } as CSSProperties}
        >
          {current.kind === 'stamp' ? (
            <>
              <span className={styles.toastKicker}>Stamp</span>
              <span className={styles.toastTitle}>{current.stamp.title}</span>
              <span className={styles.toastBody}>{current.stamp.detail}</span>
              <Link href="/play#stamps" className={styles.toastLink}>
                All stamps
              </Link>
            </>
          ) : (
            <PullCard layer={current.layer} />
          )}
          <button type="button" className={styles.toastClose} aria-label="Dismiss" onClick={dismiss}>
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
              <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      ) : null}
    </div>
  );
}

// The layer card: the digest, a progress bar that fills while the status
// walks through the pull, then the instruction and the true thing.
function PullCard({ layer }: { layer: Layer }) {
  const [phase, setPhase] = useState<0 | 1 | 2>(0);
  useEffect(() => {
    const quick = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (quick) {
      setPhase(2);
      return;
    }
    const a = window.setTimeout(() => setPhase(1), DOWNLOAD_MS);
    const b = window.setTimeout(() => setPhase(2), DOWNLOAD_MS + EXTRACT_MS);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, [layer.id]);

  const { pulled } = imageProgress();
  const next = nextLayer();
  const status = phase === 0 ? 'Downloading' : phase === 1 ? 'Extracting' : 'Pull complete';
  const done = phase === 2;

  return (
    <>
      <span className={styles.toastKicker}>Pulling from {IMAGE_REPO}</span>
      <span className={styles.pullLine}>
        <span className={styles.pullDigest}>{digestFor(layer.id)}</span>
        <span className={styles.pullStatus} data-done={done ? '' : undefined}>
          {status}
        </span>
      </span>
      <span
        className={styles.pullBar}
        aria-hidden
        style={{ '--fill': `${DOWNLOAD_MS + EXTRACT_MS}ms` } as CSSProperties}
      />
      <span className={styles.pullInstr} data-shown={done ? '' : undefined}>
        {layer.instruction}
      </span>
      <span className={styles.toastBody} data-shown={done ? '' : undefined}>
        {layer.fact}
      </span>
      <span className={styles.pullFoot}>
        <Link href="/me" className={styles.toastLink}>
          {pulled} of {LAYER_COUNT} layers
        </Link>
        {next?.href ? (
          <>
            {' · '}
            <mark className="hl" data-on style={{ '--hl-delay': '1000ms' } as CSSProperties}>
              next in{' '}
              <Link href={next.href} className={styles.toastLink}>
                {next.room.replace(/,.*$/, '')}
              </Link>
            </mark>
          </>
        ) : pulled === LAYER_COUNT ? (
          <>
            {' · '}
            <Link href="/me" className={styles.toastLink}>
              run it
            </Link>
          </>
        ) : null}
      </span>
    </>
  );
}
