'use client';

// /run: the site as a container image, as five commands. Each block has a
// Copy button; when the clipboard is not available (an insecure origin, an
// older browser) the button selects the text instead and says so. The sha
// is server-rendered from the build snapshot, so the markup agrees on both
// sides; the only client state is which button was pressed last.

import { useEffect, useRef, useState } from 'react';
import Link from '@/components/Site/Link';
import { unlockDiscovery } from '@/lib/discoveries';
import styles from './run.module.css';

const IMAGE = 'ghcr.io/sbmagar13/sagarbudhathoki.com';
const REPO_URL = 'https://github.com/sbmagar13/sbmagar13.github.io';
const COPIED_MS = 2000;

type CopyState = 'idle' | 'copied' | 'select';

function Command({
  id,
  tool,
  label,
  lines,
  then,
  onCopy,
}: {
  id: string;
  // The small word in the block's top bar.
  tool: string;
  // Completes "Copy the ..." for the button's accessible name.
  label: string;
  lines: string[];
  // A line under the command that is not part of what gets copied.
  then?: string;
  onCopy?: () => void;
}) {
  const [state, setState] = useState<CopyState>('idle');
  const code = useRef<HTMLElement>(null);
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  const settle = (next: CopyState) => {
    setState(next);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setState('idle');
    }, COPIED_MS);
  };

  const selectText = () => {
    const el = code.current;
    if (!el) return;
    try {
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    } catch {
      // nothing to select into; the text is still on the page
    }
  };

  const copy = async () => {
    const text = lines.join('\n');
    try {
      if (!navigator.clipboard?.writeText) throw new Error('no clipboard');
      await navigator.clipboard.writeText(text);
      settle('copied');
      onCopy?.();
    } catch {
      selectText();
      settle('select');
    }
  };

  return (
    <div className={styles.block} data-testid={`run-cmd-${id}`}>
      <div className={styles.bar}>
        <span className={styles.tool}>{tool}</span>
        <button
          type="button"
          className={styles.copy}
          data-testid={`run-copy-${id}`}
          aria-label={state === 'idle' ? `Copy the ${label}` : undefined}
          aria-live="polite"
          onClick={() => void copy()}
        >
          {state === 'copied' ? 'Copied' : state === 'select' ? 'Select and copy' : 'Copy'}
        </button>
      </div>
      {/* The block scrolls sideways on narrow screens, so it has to be reachable by keyboard. */}
      <pre className={styles.pre} tabIndex={0}>
        <code ref={code} className={styles.code}>
          {lines.map((line, i) => (
            <span key={i} className={styles.line}>
              {line}
            </span>
          ))}
        </code>
      </pre>
      {then ? <p className={styles.then}>{then}</p> : null}
    </div>
  );
}

export default function Run({ sha }: { sha: string }) {
  const tag = sha || 'latest';

  return (
    <div className={styles.run}>
      <p className={styles.tag} data-testid="run-tag">
        {sha ? (
          <>
            This copy of the site was built from commit <code className={styles.sha}>{sha}</code>, which is also the
            tag of the image built with it.
          </>
        ) : (
          <>The snapshot this page was built from has no deploy in it yet, so the commands below use the latest tag.</>
        )}
      </p>

      <section className={styles.section} aria-labelledby="docker-h">
        <h2 id="docker-h" className={styles.h2}>
          Run it with Docker
        </h2>
        <Command
          id="docker"
          tool="docker"
          label="docker command"
          lines={[`docker run --rm -p 8080:8080 ${IMAGE}`]}
          then="then open http://localhost:8080"
          onCopy={() => unlockDiscovery('run')}
        />
        <p className={styles.p}>
          What you get is this site, served by nginx as a non-root user, with the service worker, the games, the
          tools and the terminal all working offline. The container is removed when you stop it.
        </p>
      </section>

      <section className={styles.section} aria-labelledby="pinned-h">
        <h2 id="pinned-h" className={styles.h2}>
          Pin a version
        </h2>
        <Command id="pinned" tool="docker" label="pinned pull command" lines={[`docker pull ${IMAGE}:${tag}`]} />
        <p className={styles.p}>
          Tags are commit shas, the same ones on the deploy log at{' '}
          <Link href="/status" className={styles.link}>
            /status
          </Link>
          , so an image can always be matched to the commit and the deploy that made it. The latest tag moves with
          every deploy; a sha does not.
        </p>
      </section>

      <section className={styles.section} aria-labelledby="k8s-h">
        <h2 id="k8s-h" className={styles.h2}>
          Run it in a cluster
        </h2>
        <Command
          id="k8s"
          tool="kubectl"
          label="kubectl commands"
          lines={['kubectl apply -f https://sagarbudhathoki.com/k8s.yaml', 'kubectl port-forward svc/sagarbudhathoki-com 8080:80']}
          then="then open http://localhost:8080"
        />
        <p className={styles.p}>
          Two replicas behind a ClusterIP service, with a read-only root filesystem, every capability dropped, a
          seccomp profile, and requests of ten millicores and sixteen megabytes each. The manifest is served by
          this site, at{' '}
          <a href="/k8s.yaml" className={styles.link}>
            /k8s.yaml
          </a>
          , so the URL is the install.
        </p>
      </section>

      <section className={styles.section} aria-labelledby="verify-h">
        <h2 id="verify-h" className={styles.h2}>
          Verify where it came from
        </h2>
        <Command
          id="verify"
          tool="gh"
          label="verify command"
          lines={[`gh attestation verify oci://${IMAGE}:latest --owner sbmagar13`]}
        />
        <p className={styles.p}>
          Checks the signed provenance GitHub attached at build time: that the image was built by the deploy
          workflow of this repository, from the commit the tag names, on a GitHub-hosted runner. If anyone rebuilt
          it elsewhere, the check fails.
        </p>
      </section>

      <section className={styles.section} aria-labelledby="source-h">
        <h2 id="source-h" className={styles.h2}>
          Build it from source
        </h2>
        <Command
          id="source"
          tool="git"
          label="build from source command"
          lines={[
            'git clone https://github.com/sbmagar13/sbmagar13.github.io && cd sbmagar13.github.io && npm ci && npm run build && npx serve out',
          ]}
        />
        <p className={styles.p}>
          The same export, from source. The Dockerfile in{' '}
          <a href={REPO_URL} className={styles.link} target="_blank" rel="noopener noreferrer">
            the repository
          </a>{' '}
          copies the out directory that this produces into the nginx image; there is no build step inside the
          container.
        </p>
      </section>

      <section className={styles.section} aria-labelledby="inside-h">
        <h2 id="inside-h" className={styles.h2}>
          What is in the image
        </h2>
        <ul className={styles.list}>
          <li>nginx-unprivileged on Alpine, listening on port 8080, running as uid 101.</li>
          <li>
            The export: the HTML of every page, the scripts, the styles, the fonts, the service worker, the search
            index, resume.json and resume.txt.
          </li>
          <li>No Node at runtime. The pages were rendered when the image was built.</li>
          <li>
            No network calls from the image itself. The pages make the ones they always make: the round trips to
            AWS on the home page, the deploy and probe logs from GitHub on /status, and the resolvers behind the dig
            tool.
          </li>
          <li>A health check: busybox wget against the home page every thirty seconds.</li>
          <li>Built for linux/amd64 and linux/arm64, so Apple silicon runs it natively, with no emulation.</li>
        </ul>
      </section>
    </div>
  );
}
