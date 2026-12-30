'use client';

import { useEffect, useRef, useState } from 'react';
import Link from '@/components/Site/Link';
import { usePathname } from 'next/navigation';
import { SectionTitle } from '@/components/Site/Page';
import { getVisited, onVisited, normalizePath, ourKeys, forgetEverything, recordVisit } from '@/lib/visited';
import { unlockDiscovery } from '@/lib/discoveries';
import { clearOverride } from '@/components/Site/theme';
import ShareVisit from '@/components/Fun/ShareVisit';
import play from '@/components/Play/play.module.css';
import { allPaths, countVisited, type Wing } from './rooms';
import styles from './map.module.css';
import Walk from './Walk';

// How long the "Yes, forget everything" confirmation stays armed.
const ARM_MS = 8000;

type Stage = 'idle' | 'armed' | 'done';

export default function Map({ wings }: { wings: Wing[] }) {
  // Storage is read after mount, so the server render and the first client
  // render agree (no rooms inked, no numbers).
  const [ready, setReady] = useState(false);
  const [visited, setVisited] = useState<string[]>([]);
  const [keys, setKeys] = useState<string[]>([]);
  const [stage, setStage] = useState<Stage>('idle');
  const timer = useRef<number | null>(null);

  const here = normalizePath(usePathname() ?? '/map');
  const total = allPaths(wings).length;
  const n = ready ? countVisited(wings, visited) : 0;

  useEffect(() => {
    const refresh = () => {
      setVisited(getVisited());
      setKeys(ourKeys());
    };
    refresh();
    setReady(true);
    return onVisited(refresh);
  }, []);

  // The stamp for inking every room. Idempotent, so firing on every change
  // is fine; an effect rather than a state updater so the toast can set
  // state in peace.
  useEffect(() => {
    if (ready && total > 0 && n === total) unlockDiscovery('everywhere');
  }, [ready, n, total]);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  function onForget() {
    if (stage !== 'armed') {
      setStage('armed');
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setStage('idle'), ARM_MS);
      return;
    }
    if (timer.current) window.clearTimeout(timer.current);
    forgetEverything();
    // The theme key is gone too; tell the footer so its line updates.
    clearOverride();
    // You are still standing in this room, so it goes straight back on.
    recordVisit('/map');
    setVisited(getVisited());
    setKeys(ourKeys());
    setStage('done');
  }

  const k = keys.length;
  // Right after Forget me, the only key left is the one this page just wrote.
  const onlyRooms = k === 1 && keys[0] === 'site:visited';

  return (
    <>
      <p className={styles.progress} aria-live="polite">
        {!ready ? null : n === total ? (
          <>Every room. Housekeeping has been informed.</>
        ) : n <= 1 ? (
          <>One room inked, this one, which is fair.</>
        ) : (
          <>
            <span className={styles.num}>{n}</span> of <span className={styles.num}>{total}</span> rooms. The rest are
            not locked.
          </>
        )}
      </p>

      <div className={styles.shareRow}>
        <ShareVisit wings={wings} className={styles.share} />
      </div>

      <Walk wings={wings} visited={visited} here={here} ready={ready} />

      <div className={styles.plan} aria-label="Floor plan">
        {wings.map((w) => (
          <section key={w.name} className={styles.wing} aria-labelledby={`wing-${slug(w.name)}`}>
            <h2 id={`wing-${slug(w.name)}`} className={styles.wingName}>
              {w.name}
            </h2>
            <ul className={styles.rooms} data-cascade="">
              {w.rooms.map((r) => {
                const seen = ready && visited.includes(r.path);
                const current = r.path === here;
                return (
                  <li key={r.path} className={styles.roomItem}>
                    <Link
                      href={r.path}
                      className={styles.room}
                      data-cursor={current ? 'Here' : seen ? 'Again' : 'Enter'}
                      data-visited={seen ? '' : undefined}
                      data-here={current ? '' : undefined}
                      aria-current={current ? 'page' : undefined}
                    >
                      <span className={styles.corner} aria-hidden>
                        {current ? <span className={styles.hereLabel}>you are here</span> : null}
                        <span className={styles.ink} />
                      </span>
                      <span className={styles.roomTitle}>{r.title}</span>
                      <span className={styles.roomPath}>{r.path}</span>
                      {r.note ? <span className={styles.roomNote}>{r.note}</span> : null}
                      <span className={play.srOnly}>{seen ? ', visited' : ', not yet visited'}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      <ul className={styles.legend} aria-label="Legend">
        <li className={styles.legendItem}>
          <span className={`${styles.swatch} ${styles.swatchOut}`} aria-hidden />
          not yet
        </li>
        <li className={styles.legendItem}>
          <span className={`${styles.swatch} ${styles.swatchSeen}`} aria-hidden />
          been there
        </li>
        <li className={styles.legendItem}>
          <span className={`${styles.swatch} ${styles.swatchHere}`} aria-hidden />
          you are here
        </li>
      </ul>

      <SectionTitle id="remembers">What this site remembers</SectionTitle>
      <p className={styles.keys}>
        {!ready ? null : k === 0 ? (
          <>Nothing yet. Either you got here very fast, or this browser is not letting the site write anything down.</>
        ) : onlyRooms ? (
          <>
            <span className={styles.num}>1</span> key in this browser&apos;s localStorage, and it is the rooms above.
            Nothing was ever sent anywhere, so there is nothing to clear on my side.
          </>
        ) : (
          <>
            <span className={styles.num}>{k}</span> {k === 1 ? 'key' : 'keys'} in this browser&apos;s localStorage:
            stamps, scores, streaks, the rooms above and the theme you picked. Nothing was ever sent anywhere, so
            there is nothing to clear on my side.
          </>
        )}
      </p>
      <div className={play.btnRow}>
        <button type="button" className={play.btn} onClick={onForget} data-armed={stage === 'armed' ? '' : undefined}>
          {stage === 'armed' ? 'Yes, forget everything' : 'Forget me'}
        </button>
      </div>
      <p className={styles.forgetLine} aria-live="polite">
        {stage === 'armed'
          ? 'This clears every key this site wrote. Stamps, streaks, scores, this map.'
          : stage === 'done'
            ? 'Done. Nice to meet you.'
            : null}
      </p>
    </>
  );
}

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
}
