'use client';

// The image, glimpsed from the home page: a smaller halftone, the count, and
// the way to the rest. Reads the pulled list after mount, so the server
// render and the first client render agree.

import { useEffect, useState } from 'react';
import Link from '@/components/Site/Link';
import Highlight from '@/components/Site/Highlight';
import { LAYERS, LAYER_COUNT, nextLayer, onImageChange, pulledLayers } from '@/lib/image';
import Portrait from './Portrait';
import styles from './me.module.css';

const IDS = LAYERS.map((l) => l.id);

export default function Peek() {
  const [pulled, setPulled] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setPulled(pulledLayers());
    setReady(true);
    return onImageChange(() => setPulled(pulledLayers()));
  }, []);

  const n = pulled.length;
  const next = nextLayer(pulled);
  return (
    <div className={styles.peek}>
      <Portrait
        src="/me/portrait-s.jpg"
        tiles="/me/portrait-s.jpg"
        layerIds={IDS}
        pulled={pulled}
        columns={40}
        label={`A halftone portrait of Sagar Budhathoki, ${n} of ${LAYER_COUNT} layers pulled`}
      />
      <div className={styles.peekText}>
        <p>
          Me, as a container image. Twelve layers, each one a true thing about where I live, what I studied,
          the platform I run, the outage, the recovery, and what I want next.{' '}
          <Highlight>Each layer is pulled from a different room on this site, and each one develops a piece of the photograph.</Highlight>
        </p>
        <p>
          <span className={styles.peekCount}>
            {!ready
              ? ' '
              : n === 0
                ? 'No layers yet.'
                : n === LAYER_COUNT
                  ? `All ${LAYER_COUNT} layers.`
                  : `${n} of ${LAYER_COUNT} layers.`}
          </span>{' '}
          <Link href="/me" className={styles.peekLink}>
            {ready && n === LAYER_COUNT ? 'Run the image' : 'See the pull log'}
          </Link>
          {ready ? '.' : null}
          {ready && next?.href ? (
            <>
              {' '}
              <span className={styles.peekNext}>
                <Highlight delay={500}>
                  Next one is in {next.room.replace(/,.*$/, '')}:{' '}
                  <Link href={next.href} className={styles.peekLink}>
                    {next.go.toLowerCase()}
                  </Link>
                  .
                </Highlight>
              </span>
            </>
          ) : null}
        </p>
      </div>
    </div>
  );
}
