'use client';

// /machines: every surface of this site that a program is meant to read,
// each with the exact request and a Try it button that runs that request
// from the visitor's browser and shows the first lines of what came back.
// The list is data. Nothing is fetched at render time, so the server markup
// and the first client render agree; a press does the work, with the cache
// off. What comes back is shown as text, clipped, never as markup.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from '@/components/Site/Link';
import styles from './machines.module.css';

const SITE = 'https://sagarbudhathoki.com';
const RAW = 'https://raw.githubusercontent.com/sbmagar13/sbmagar13.github.io';
const API = 'https://api.github.com/repos/sbmagar13/sbmagar13.github.io';
const IMAGE = 'ghcr.io/sbmagar13/sagarbudhathoki.com';
const MCP_URL = 'https://github.com/sbmagar13/portfolio-mcp';

const TIMEOUT_MS = 10_000;
const MAX_LINES = 12;
const MAX_CHARS = 600;
const COPIED_MS = 2000;

interface Surface {
  n: number;
  // The short name on the row: the path, or the file name on a mirror.
  name: string;
  // The media type a program should expect.
  type: string;
  what: ReactNode;
  // The command in the block. The MCP server has a link instead.
  command?: string;
  tool?: string;
  // What Try it fetches. Same-origin paths stay relative, so a copy of the
  // site served from a container asks itself. None for the image and MCP.
  fetchUrl?: string;
  // Where the name links to.
  href?: string;
  external?: boolean;
  // A caveat that holds today, said plainly.
  note?: ReactNode;
}

const SAME_ORIGIN: Surface[] = [
  {
    n: 1,
    name: '/search.json',
    type: 'application/json',
    what: (
      <>
        The search index behind the Cmd K palette, as <code>{'{ items: [{ id, title, hint, group, href, keys }] }'}</code>:
        one row for every page, game, tool, glossary term, port, status code, exit code, fact and post. Built at
        export time.
      </>
    ),
    command: `curl ${SITE}/search.json`,
    fetchUrl: '/search.json',
    href: '/search.json',
  },
  {
    n: 2,
    name: '/resume.json',
    type: 'application/json',
    what: (
      <>
        The resume in the{' '}
        <a href="https://jsonresume.org/schema/" className={styles.link} target="_blank" rel="noopener noreferrer">
          JSON Resume schema
        </a>
        .
      </>
    ),
    command: `curl ${SITE}/resume.json`,
    fetchUrl: '/resume.json',
    href: '/resume.json',
  },
  {
    n: 3,
    name: '/resume.txt',
    type: 'text/plain',
    what: <>The resume as plain text, 78 columns, for curl.</>,
    command: `curl ${SITE}/resume.txt`,
    fetchUrl: '/resume.txt',
    href: '/resume.txt',
  },
  {
    n: 4,
    name: '/version.json',
    type: 'application/json',
    what: (
      <>
        <code>{'{ sha, builtAt, snapshotAt }'}</code>: which commit this export is. The sha is the same one that tags
        the container image.
      </>
    ),
    command: `curl ${SITE}/version.json`,
    fetchUrl: '/version.json',
    href: '/version.json',
  },
  {
    n: 5,
    name: '/openapi.json',
    type: 'application/json',
    what: <>This list as an OpenAPI 3.1 document: one GET per surface, with the media type and the schema where the shape is known.</>,
    command: `curl ${SITE}/openapi.json`,
    fetchUrl: '/openapi.json',
    href: '/openapi.json',
  },
  {
    n: 6,
    name: '/sitemap.xml',
    type: 'application/xml',
    what: <>Every page.</>,
    command: `curl ${SITE}/sitemap.xml`,
    fetchUrl: '/sitemap.xml',
    href: '/sitemap.xml',
  },
  {
    n: 7,
    name: '/feed.xml',
    type: 'application/xml',
    what: <>The blog as RSS.</>,
    command: `curl ${SITE}/feed.xml`,
    fetchUrl: '/feed.xml',
    href: '/feed.xml',
  },
  {
    n: 8,
    name: '/llms.txt',
    type: 'text/plain',
    what: <>A plain-text guide to the site for assistants and crawlers.</>,
    command: `curl ${SITE}/llms.txt`,
    fetchUrl: '/llms.txt',
    href: '/llms.txt',
  },
  {
    n: 9,
    name: '/k8s.yaml',
    type: 'text/yaml',
    what: (
      <>
        A Kubernetes Deployment and a Service that run this site from its image. The URL is the install:{' '}
        <code>kubectl apply -f {SITE}/k8s.yaml</code>.
      </>
    ),
    command: `curl ${SITE}/k8s.yaml`,
    fetchUrl: '/k8s.yaml',
    href: '/k8s.yaml',
  },
  {
    n: 10,
    name: '/manifest.webmanifest',
    type: 'application/manifest+json',
    what: <>The web app manifest.</>,
    command: `curl ${SITE}/manifest.webmanifest`,
    fetchUrl: '/manifest.webmanifest',
    href: '/manifest.webmanifest',
  },
  {
    n: 11,
    name: '/sw.js',
    type: 'text/javascript',
    what: <>The service worker, regenerated on every deploy. Try it shows the first lines of the script.</>,
    command: `curl ${SITE}/sw.js`,
    fetchUrl: '/sw.js',
    href: '/sw.js',
  },
  {
    n: 19,
    name: '/integrity.json',
    type: 'application/json',
    what: (
      <>
        The manifest behind the verify page: a SHA-256 and a size for every file the export serves, written right before
        the deploy. <Link href="/verify">Verify</Link> hashes what your browser received against it.
      </>
    ),
    command: `curl ${SITE}/integrity.json`,
    fetchUrl: '/integrity.json',
    href: '/integrity.json',
    note: 'New this round: it may answer 404 until the next deploy.',
  },
  {
    n: 20,
    name: '/integrity.sigstore.json',
    type: 'application/json',
    what: (
      <>
        The Sigstore bundle GitHub produced when it attested the manifest: the signed statement naming the workflow, the
        repository and the commit, and the entry in the public transparency log. Check it with{' '}
        <code>gh attestation verify integrity.json --owner sbmagar13</code>.
      </>
    ),
    command: `curl ${SITE}/integrity.sigstore.json`,
    fetchUrl: '/integrity.sigstore.json',
    href: '/integrity.sigstore.json',
    note: 'New this round: it may answer 404 until the next deploy.',
  },
];

const ELSEWHERE: Surface[] = [
  {
    n: 12,
    name: 'probes.json',
    type: 'application/json',
    what: (
      <>
        The probe log behind{' '}
        <Link href="/status" className={styles.link}>
          /status
        </Link>
        , one row per fifteen minutes as <code>[epochSeconds, worstHttpStatus, firstByteMs, fullPageMs]</code>,
        plus <code>fails</code>. Rewritten by a GitHub Actions workflow on the status branch.
      </>
    ),
    command: `curl ${RAW}/status/probes.json`,
    fetchUrl: `${RAW}/status/probes.json`,
    href: `${RAW}/status/probes.json`,
    external: true,
  },
  {
    n: 13,
    name: 'badge.svg',
    type: 'image/svg+xml',
    what: <>An SVG badge of the current state, written next to the probe log.</>,
    command: `curl ${RAW}/status/badge.svg`,
    fetchUrl: `${RAW}/status/badge.svg`,
    href: `${RAW}/status/badge.svg`,
    external: true,
    note: 'New this round: it may answer 404 until the next probe runs.',
  },
  {
    n: 14,
    name: 'quality.json',
    type: 'application/json',
    what: <>Lighthouse and axe results, measured against the live site after every deploy, on the quality branch.</>,
    command: `curl ${RAW}/quality/quality.json`,
    fetchUrl: `${RAW}/quality/quality.json`,
    href: `${RAW}/quality/quality.json`,
    external: true,
    note: 'New this round: it may answer 404 until the first run.',
  },
  {
    n: 15,
    name: 'the deploy log',
    type: 'application/json',
    what: <>The last five runs of the deploy workflow, from GitHub&apos;s API.</>,
    command: `curl ${API}/actions/workflows/deploy.yml/runs?per_page=5`,
    fetchUrl: `${API}/actions/workflows/deploy.yml/runs?per_page=5`,
    href: `${API}/actions/workflows/deploy.yml/runs?per_page=5`,
    external: true,
    note: 'GitHub allows sixty unauthenticated requests an hour per address, so a 403 here means you have spent them.',
  },
  {
    n: 16,
    name: 'the incidents',
    type: 'application/json',
    what: <>Incidents, as issues labelled incident, opened and closed by the probe. The same rate limit applies.</>,
    command: `curl "${API}/issues?labels=incident&state=all"`,
    fetchUrl: `${API}/issues?labels=incident&state=all`,
    href: `${API}/issues?labels=incident&state=all`,
    external: true,
  },
  {
    n: 17,
    name: IMAGE,
    type: 'container image',
    what: (
      <>
        The site as a container image, tagged <code>latest</code> and with the short commit sha. A registry speaks
        the Docker protocol, not something a browser fetches, so there is no Try it. The rest of the story is at{' '}
        <Link href="/run" className={styles.link}>
          /run
        </Link>
        .
      </>
    ),
    command: `docker run --rm -p 8080:8080 ${IMAGE}`,
    tool: 'docker',
    href: '/run',
  },
  {
    n: 18,
    name: 'portfolio-mcp',
    type: 'mcp server',
    what: <>The MCP server for the career data, in its own repository.</>,
    href: MCP_URL,
    external: true,
  },
];

type Result =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | {
      kind: 'done';
      status: number;
      statusText: string;
      type: string;
      // content-length as sent, when the header is readable here.
      length: number | null;
      // Bytes of the decoded body, measured.
      measured: number;
      body: string;
      more: number;
    }
  | { kind: 'failed'; message: string };

type CopyState = 'idle' | 'copied' | 'select';

const BYTES = new TextEncoder();

// The first lines of a body: at most MAX_LINES lines and MAX_CHARS
// characters, with the count of bytes that did not fit.
function clipBody(text: string): { shown: string; more: number } {
  const clean = text.replace(/\r/g, '');
  let shown = clean.split('\n').slice(0, MAX_LINES).join('\n');
  if (shown.length > MAX_CHARS) shown = shown.slice(0, MAX_CHARS);
  const more = BYTES.encode(clean).length - BYTES.encode(shown).length;
  return { shown, more: Math.max(0, more) };
}

async function fetchSurface(url: string): Promise<Result> {
  const ac = new AbortController();
  const timer = window.setTimeout(() => ac.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { cache: 'no-store', signal: ac.signal });
    const text = await res.text();
    const lengthHeader = res.headers.get('content-length');
    const { shown, more } = clipBody(text);
    return {
      kind: 'done',
      status: res.status,
      statusText: res.statusText,
      type: res.headers.get('content-type') ?? '',
      length: lengthHeader && /^\d+$/.test(lengthHeader) ? Number(lengthHeader) : null,
      measured: BYTES.encode(text).length,
      body: shown,
      more,
    };
  } catch (e) {
    if (ac.signal.aborted) return { kind: 'failed', message: `no answer within ${TIMEOUT_MS / 1000} seconds` };
    const reason = e instanceof Error && e.message ? e.message : 'the request failed';
    return { kind: 'failed', message: `${reason}, which is a network error, a blocked cross-origin read, or no connection` };
  } finally {
    window.clearTimeout(timer);
  }
}

function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} kB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function ResponseText({ r, name }: { r: Result; name: string }) {
  if (r.kind === 'idle') {
    return <>Nothing fetched yet. Try it runs the request from this browser, with the cache off, and shows the first lines here.</>;
  }
  if (r.kind === 'loading') return <>Fetching {name} ...</>;
  if (r.kind === 'failed') {
    return (
      <>
        <span className={styles.bad}>Could not fetch {name} from this browser: {r.message}.</span>
        {'\n'}The command above still works from a shell.
      </>
    );
  }
  const ok = r.status < 400;
  return (
    <>
      <span className={ok ? styles.good : styles.bad}>
        HTTP {r.status}
        {r.statusText ? ` ${r.statusText}` : ''}
      </span>
      {'\n'}
      <span className={styles.meta}>content-type: {r.type || '(none sent)'}</span>
      {'\n'}
      <span className={styles.meta}>
        {r.length !== null ? `content-length: ${r.length}` : `size: ${r.measured} bytes, measured here`}
      </span>
      {'\n\n'}
      {r.body ? r.body : <span className={styles.meta}>(empty body)</span>}
      {r.more > 0 ? (
        <>
          {'\n'}
          <span className={styles.more}>... ({r.more} more bytes)</span>
        </>
      ) : null}
    </>
  );
}

// A one-line summary for assistive tech, so the whole body is not read out.
function summary(r: Result, name: string): string {
  if (r.kind === 'loading') return `Fetching ${name}.`;
  if (r.kind === 'failed') return `Could not fetch ${name}: ${r.message}.`;
  if (r.kind === 'done') {
    return `${name} answered ${r.status}${r.type ? `, ${r.type.split(';')[0]}` : ''}, ${fmtBytes(r.length ?? r.measured)}.`;
  }
  return '';
}

function Row({ s }: { s: Surface }) {
  const [result, setResult] = useState<Result>({ kind: 'idle' });
  const [copy, setCopy] = useState<CopyState>('idle');
  const code = useRef<HTMLElement>(null);
  const timer = useRef<number | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  const settle = (next: CopyState) => {
    setCopy(next);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setCopy('idle');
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

  const doCopy = async () => {
    if (!s.command) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('no clipboard');
      await navigator.clipboard.writeText(s.command);
      settle('copied');
    } catch {
      selectText();
      settle('select');
    }
  };

  const tryIt = async () => {
    if (!s.fetchUrl || result.kind === 'loading') return;
    setResult({ kind: 'loading' });
    const next = await fetchSurface(s.fetchUrl);
    if (alive.current) setResult(next);
  };

  const nameNode = s.href ? (
    s.href.startsWith('/') && !/\.[a-z]+$/.test(s.href) ? (
      <Link href={s.href} className={styles.nameLink}>
        {s.name}
      </Link>
    ) : (
      <a
        href={s.href}
        className={styles.nameLink}
        target={s.external ? '_blank' : undefined}
        rel={s.external ? 'noopener noreferrer' : undefined}
      >
        {s.name}
      </a>
    )
  ) : (
    s.name
  );

  return (
    <li className={styles.row} data-testid={`machines-row-${s.n}`}>
      <div className={styles.head}>
        <span className={styles.n} aria-hidden="true">
          {String(s.n).padStart(2, '0')}
        </span>
        <h3 className={styles.h3}>{nameNode}</h3>
        <span className={styles.type}>{s.type}</span>
      </div>
      <p className={styles.what}>{s.what}</p>
      {s.note ? <p className={styles.note}>{s.note}</p> : null}

      {s.command ? (
        <div className={styles.block}>
          <div className={styles.bar}>
            <span className={styles.tool}>{s.tool ?? 'curl'}</span>
            <span className={styles.buttons}>
              <button
                type="button"
                className={styles.btn}
                aria-label={copy === 'idle' ? `Copy the command for ${s.name}` : undefined}
                aria-live="polite"
                onClick={() => void doCopy()}
              >
                {copy === 'copied' ? 'Copied' : copy === 'select' ? 'Select and copy' : 'Copy'}
              </button>
              {s.fetchUrl ? (
                <button
                  type="button"
                  className={styles.try}
                  aria-label={`Try ${s.name}`}
                  aria-busy={result.kind === 'loading' || undefined}
                  onClick={() => void tryIt()}
                >
                  {result.kind === 'loading' ? 'Fetching' : result.kind === 'idle' ? 'Try it' : 'Try again'}
                </button>
              ) : null}
            </span>
          </div>
          {/* The block scrolls sideways on narrow screens, so it has to be reachable by keyboard. */}
          <pre className={styles.pre} tabIndex={0}>
            <code ref={code} className={styles.code}>
              <span className={styles.line}>{s.command}</span>
            </code>
          </pre>
        </div>
      ) : s.href ? (
        <p className={styles.linkLine}>
          <a href={s.href} className={styles.link} target="_blank" rel="noopener noreferrer">
            {s.href.replace(/^https:\/\//, '')}
          </a>
        </p>
      ) : null}

      {s.fetchUrl ? (
        <>
          <pre
            className={styles.response}
            data-state={result.kind}
            data-testid={`machines-response-${s.n}`}
            tabIndex={0}
            aria-label={`Response from ${s.name}`}
            aria-busy={result.kind === 'loading' || undefined}
          >
            <ResponseText r={result} name={s.name} />
          </pre>
          <p className={styles.hidden} role="status">
            {summary(result, s.name)}
          </p>
        </>
      ) : null}
    </li>
  );
}

export default function Machines() {
  return (
    <div className={styles.machines} data-testid="machines-list">
      <section className={styles.section} aria-labelledby="same-origin-h">
        <h2 id="same-origin-h" className={styles.h2}>
          Same origin
        </h2>
        <p className={styles.sectionNote}>
          Eleven files under this domain. The commands name the live site; the buttons ask
          the origin this page came from, so a copy running from the container or a local checkout answers for
          itself.
        </p>
        <ol className={styles.list}>
          {SAME_ORIGIN.map((s) => (
            <Row key={s.n} s={s} />
          ))}
        </ol>
      </section>

      <section className={styles.section} aria-labelledby="elsewhere-h">
        <h2 id="elsewhere-h" className={styles.h2}>
          Elsewhere
        </h2>
        <p className={styles.sectionNote}>
          Two GitHub hosts this site writes to from its workflows, a registry, and a repository. The first five allow
          cross-origin reads, so Try it works for them too; the image and the MCP server are not things a browser can
          fetch.
        </p>
        <ol className={styles.list}>
          {ELSEWHERE.map((s) => (
            <Row key={s.n} s={s} />
          ))}
        </ol>
      </section>
    </div>
  );
}
