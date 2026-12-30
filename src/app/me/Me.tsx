'use client';

// The page behind /me: the halftone on the left with the count, the next
// room and a strip of every room; the pull log on the right, where a row
// still in its room shows its Dockerfile line redacted and says where to
// go; and the container that runs once every layer is in. Reads the pulled
// list from local storage after mount (so the server render and the first
// client render agree), then follows pulls as they happen.

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import Link from '@/components/Site/Link';
import Scramble from '@/components/Site/Scramble';
import Highlight from '@/components/Site/Highlight';
import { IDENTITY } from '@/data/career';
import { unlockDiscovery } from '@/lib/discoveries';
import {
  IMAGE_NAME,
  IMAGE_REPO,
  LAYERS,
  LAYER_COUNT,
  digestFor,
  imageDigest,
  nextLayer,
  onImageChange,
  pullLayer,
  pulledLayers,
  redact,
  resetImage,
} from '@/lib/image';
import Portrait from '@/components/Me/Portrait';
import ShareMe from '@/components/Me/ShareMe';
import styles from '@/components/Me/me.module.css';

const IDS = LAYERS.map((l) => l.id);
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

export default function Me() {
  const [pulled, setPulled] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const known = useRef<Set<string>>(new Set());

  useEffect(() => {
    const first = pulledLayers();
    known.current = new Set(first);
    setPulled(first);
    setReady(true);
    return onImageChange(() => {
      const now = pulledLayers();
      const arrived = now.find((id) => !known.current.has(id)) ?? null;
      known.current = new Set(now);
      setPulled(now);
      if (arrived) setFresh(arrived);
      if (now.length === 0) setRunning(false);
    });
  }, []);

  const n = pulled.length;
  const complete = n === LAYER_COUNT;
  const next = nextLayer(pulled);

  // The stamp lands once the photograph is fully in.
  useEffect(() => {
    if (!running) return;
    const t = window.setTimeout(() => unlockDiscovery('image'), 1500);
    return () => window.clearTimeout(t);
  }, [running]);

  const startOver = () => {
    resetImage();
    setRunning(false);
    // The base layer comes back on its own, the way it did the first time.
    window.setTimeout(() => pullLayer('base'), 900);
  };

  const label = ready
    ? running
      ? 'Sagar Budhathoki in the Himalaya, arms folded, sunglasses, a snow peak behind him'
      : `A halftone portrait of Sagar Budhathoki, ${n} of ${LAYER_COUNT} layers pulled`
    : 'A halftone portrait of Sagar Budhathoki';

  return (
    <div className={styles.layout}>
      <div className={styles.side} data-cursor={running ? 'Running' : complete ? 'Run' : 'Pull'}>
        <Portrait
          src="/me/portrait-s.jpg"
          photo="/me/portrait.jpg"
          tiles="/me/portrait.jpg"
          layerIds={IDS}
          pulled={pulled}
          running={running}
          columns={64}
          label={label}
        />
        <p className={styles.count} aria-live="polite">
          {!ready ? (
            ' '
          ) : running ? (
            <>
              <b>Running.</b> The photograph was taken in Nepal, where the mountains are closer than the servers.
            </>
          ) : complete ? (
            <>
              <b>All {LAYER_COUNT} layers.</b> The image is complete. Run it.
            </>
          ) : n === 0 ? (
            <>
              <b>No layers yet.</b> The first one is on its way.
            </>
          ) : (
            <>
              <b>
                {n} of {LAYER_COUNT} layers.
              </b>{' '}
              {LAYER_COUNT - n === 1 ? 'One more is' : `${cap(WORDS[LAYER_COUNT - n])} more are`} in the rooms.
            </>
          )}
        </p>
        {ready && next && next.href && !running ? (
          <p className={styles.next}>
            <span className={styles.nextKicker}>Next</span>
            <Link href={next.href} className={styles.nextLink}>
              {next.go}
            </Link>
            <span className={styles.nextNote}>Stay a moment and the layer pulls itself.</span>
          </p>
        ) : null}
        <ul className={styles.chips} aria-label="Rooms that hold a layer">
          {LAYERS.filter((l) => l.href).map((l) => {
            const got = pulled.includes(l.id);
            return (
              <li key={l.id}>
                <Link
                  href={l.href as string}
                  className={styles.chip}
                  data-pulled={got ? '' : undefined}
                  title={got ? `${l.chip}: pulled` : `${l.chip}: ${l.where}`}
                >
                  <span className={styles.chipMark} aria-hidden />
                  {l.chip}
                  <span className={styles.srOnly}>{got ? ', pulled' : ', waiting'}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      <div className={styles.log}>
        <p className={styles.cmd}>docker pull {IMAGE_NAME}</p>
        <p className={styles.line}>latest: Pulling from {IMAGE_REPO}</p>
        <p className={styles.how}>
          Every room on this site holds one layer.{' '}
          <Highlight delay={600}>Walk in, stay a moment, and it pulls itself.</Highlight> A card in the corner
          tells you what you learned. The rows marked Waiting are still in their rooms, and each one says which.
        </p>
        <ol className={styles.rows} aria-label="Layers">
          {LAYERS.map((layer) => {
            const got = pulled.includes(layer.id);
            return (
              <li
                key={layer.id}
                className={styles.row}
                data-pulled={got ? '' : undefined}
                data-fresh={fresh === layer.id ? '' : undefined}
              >
                <span className={styles.digest}>
                  {fresh === layer.id ? <Scramble text={digestFor(layer.id)} /> : digestFor(layer.id)}
                </span>
                <span className={styles.status} data-wait={!got && ready ? '' : undefined}>
                  {got ? 'Pull complete' : ready ? 'Waiting' : ' '}
                </span>
                <code className={styles.instr}>{got ? layer.instruction : redact(layer.instruction)}</code>
                {got ? (
                  <p className={styles.body}>{layer.fact}</p>
                ) : (
                  <div className={styles.clue}>
                    <span className={styles.clueKicker}>Where it is</span>
                    <span className={styles.clueText}>{layer.href ? `In ${layer.room}.` : layer.where}</span>
                    {layer.href ? (
                      <Link href={layer.href} className={styles.go}>
                        {layer.go}
                      </Link>
                    ) : null}
                  </div>
                )}
              </li>
            );
          })}
        </ol>

        <p className={styles.summary}>
          {complete ? (
            <>
              Digest: {imageDigest()}
              {'\n'}
              Status: <b>Downloaded newer image for {IMAGE_NAME}</b>
            </>
          ) : (
            <>
              {ready ? `${n} of ${LAYER_COUNT} layers. ` : ''}
              Each layer is in one room of this site. The rows above say which.
            </>
          )}
        </p>

        {/* Run once every layer is in; share the card at any progress. */}
        <div className={styles.runRow}>
          {complete ? (
            running ? (
              <button type="button" className={styles.runQuiet} onClick={() => setRunning(false)}>
                docker stop sagar
              </button>
            ) : (
              <button type="button" className={styles.run} onClick={() => setRunning(true)} data-magnet="">
                docker run {IMAGE_NAME}
              </button>
            )
          ) : null}
          <ShareMe />
        </div>

        {running ? (
          <div className={styles.container} role="status">
            <Line i={0}>
              <span className={styles.containerKey}>$ </span>docker run --rm -it {IMAGE_NAME}
            </Line>
            <Line i={1}>
              <span className={styles.containerKey}>[kathmandu] </span>UTC+05:45, up
            </Line>
            <Line i={2}>
              <span className={styles.containerKey}>[entrypoint] </span>on-call, keeping a European SaaS up from
              Nepal
            </Line>
            <Line i={3}>
              <span className={styles.containerKey}>[status] </span>open to remote senior DevOps / SRE roles
            </Line>
            <Line i={4}>
              <span className={styles.containerKey}>[contact] </span>
              <a href={`mailto:${IDENTITY.email}`} className={styles.containerLink}>
                {IDENTITY.email}
              </a>
              {' · '}
              <a href="/resume.pdf" className={styles.containerLink}>
                resume
              </a>
              {' · '}
              <a href={IDENTITY.links.github} className={styles.containerLink} rel="me noopener noreferrer" target="_blank">
                GitHub
              </a>
              {' · '}
              <a href={IDENTITY.links.linkedin} className={styles.containerLink} rel="me noopener noreferrer" target="_blank">
                LinkedIn
              </a>
            </Line>
            <Line i={5}>
              <span className={styles.containerKey}>[sagar] </span>
              <span className={styles.cursor} aria-hidden />
            </Line>
          </div>
        ) : null}

        <p className={styles.foot}>
          The layers you have pulled live in this browser and nowhere else.{' '}
          {n > 0 ? (
            <>
              <button type="button" onClick={startOver}>
                Start over
              </button>{' '}
              forgets them.
            </>
          ) : null}
        </p>
      </div>
    </div>
  );
}

function Line({ i, children }: { i: number; children: React.ReactNode }) {
  return (
    <span className={styles.containerLine} style={{ '--i': i } as CSSProperties}>
      {children}
    </span>
  );
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
