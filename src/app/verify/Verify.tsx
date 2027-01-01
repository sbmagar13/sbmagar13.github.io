'use client';

// /verify: the proof runs in the visitor's browser, in order. The manifest
// is fetched and hashed; the Sigstore bundle is decoded and its subject
// digest compared with that hash; the public log is asked for the entry the
// bundle names; then the files this page is made of are fetched again and
// compared with the manifest. The server renders every row as waiting;
// nothing here reads the clock, the network or the window during render.
// The judgement is in src/lib/verify.ts, which is pure.

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from '@/components/Site/Link';
import Scramble from '@/components/Site/Scramble';
import { unlockDiscovery } from '@/lib/discoveries';
import {
  BUNDLE_PATH,
  MANIFEST_PATH,
  OWN_PATH,
  VERIFY_COMMAND,
  attestedDigest,
  blankCheck,
  commitUrl,
  decodeStatement,
  fmtMB,
  fmtSize,
  fmtUtc,
  hex,
  matchesLog,
  mergeChecks,
  parseManifest,
  pickFiles,
  provenance,
  rekorEntryUrl,
  rekorSearchUrl,
  summarize,
  tlog,
  type FileCheck,
  type Manifest,
  type Provenance,
  type TlogEntry,
} from '@/lib/verify';
import styles from './verify.module.css';

// ---- row states -------------------------------------------------------------------

type ManifestRow =
  | { state: 'pending' }
  | { state: 'ok'; manifest: Manifest; digest: string }
  | { state: 'missing' }
  | { state: 'error'; reason: string };

type AttestRow =
  | { state: 'pending' }
  | { state: 'ok' | 'mismatch'; attested: string; received: string; prov: Provenance; log: TlogEntry | null }
  | { state: 'missing' }
  | { state: 'error'; reason: string };

type RekorRow =
  | { state: 'pending' }
  | { state: 'ok'; log: TlogEntry }
  | { state: 'mismatch'; log: TlogEntry }
  | { state: 'skip'; log: TlogEntry }
  | { state: 'none' };

type FilesRow = { state: 'pending' | 'running' | 'done'; checks: FileCheck[] };

type VersionRow = { state: 'pending' } | { state: 'same' | 'differs'; sha: string } | { state: 'missing' };

type AllRow =
  | { state: 'idle' }
  | { state: 'running'; done: number; total: number; bytes: number }
  | { state: 'done'; checks: FileCheck[]; bytes: number };

type Overall = 'pending' | 'ok' | 'mismatch' | 'no-manifest' | 'no-bundle';

const WORD = {
  pending: 'waiting',
  running: 'running',
  ok: 'ok',
  mismatch: 'does not match',
  missing: 'not found',
  error: 'could not read',
  skip: 'could not check',
  none: 'nothing to look up',
  done: 'done',
  same: 'same commit',
  differs: 'different commit',
} as const;

type Word = keyof typeof WORD;

// ---- fetching and hashing, handlers only --------------------------------------------

async function sha256(buf: ArrayBuffer): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', buf));
}

interface Fetched {
  status: number;
  buf: ArrayBuffer;
}

async function fetchBytes(path: string): Promise<Fetched | null> {
  try {
    const res = await fetch(path, { cache: 'no-store' });
    return { status: res.status, buf: await res.arrayBuffer() };
  } catch {
    return null;
  }
}

// Run fn over items with at most n in flight.
async function pool<T>(items: T[], n: number, fn: (item: T) => Promise<void>): Promise<void> {
  let i = 0;
  const worker = async () => {
    while (i < items.length) {
      const item = items[i++];
      await fn(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
}

// Fetch one path and compare it with the manifest; the row that comes back.
async function checkOne(c: FileCheck): Promise<FileCheck> {
  const got = await fetchBytes(c.path);
  if (!got || got.status < 200 || got.status >= 300) return { ...c, match: 'error' };
  const actual = await sha256(got.buf);
  return { ...c, actual, bytes: c.bytes ?? got.buf.byteLength, match: actual === c.expected ? 'yes' : 'no' };
}

// Same-origin resources the page loaded, as paths.
function loadedPaths(): string[] {
  if (typeof performance === 'undefined' || !performance.getEntriesByType) return [];
  const origin = window.location.origin;
  const out: string[] = [];
  for (const e of performance.getEntriesByType('resource')) {
    try {
      const u = new URL(e.name);
      if (u.origin === origin) out.push(u.pathname + u.search);
    } catch {
      // not a URL; skip it
    }
  }
  return out;
}

// ---- the sentence at the top ------------------------------------------------------------

// Every file compared so far: the first pass, then the full run over it.
function allChecks(f: FilesRow, all: AllRow): FileCheck[] {
  return all.state === 'done' ? mergeChecks(f.checks, all.checks) : f.checks;
}

function overallOf(m: ManifestRow, a: AttestRow, f: FilesRow, all: AllRow): Overall {
  if (m.state === 'missing' || m.state === 'error') return 'no-manifest';
  if (m.state === 'pending' || a.state === 'pending' || f.state !== 'done') return 'pending';
  const checks = allChecks(f, all);
  if (a.state === 'mismatch' || checks.some((c) => c.match === 'no')) return 'mismatch';
  if (a.state === 'missing' || a.state === 'error') return 'no-bundle';
  return 'ok';
}

const NO_MANIFEST =
  'This copy has no manifest; the export writes one at deploy time, so a local build or a dev server has nothing to verify.';

function sentence(state: Overall, m: ManifestRow, a: AttestRow, f: FilesRow, all: AllRow): string {
  if (state === 'pending') return 'Checking, in order: the manifest, the attestation, the public log, then the files this page is made of.';
  if (state === 'no-manifest') return m.state === 'error' ? `${m.reason} There is nothing to compare against.` : NO_MANIFEST;
  const checks = allChecks(f, all);
  const yes = checks.filter((c) => c.match === 'yes').length;
  const bad = checks.filter((c) => c.match === 'no').length;
  const err = checks.filter((c) => c.match === 'error').length;
  const n = checks.filter((c) => c.match !== 'absent').length;
  const files = (k: number) => `${k} ${k === 1 ? 'file' : 'files'}`;
  if (state === 'mismatch') {
    const parts: string[] = [];
    if (a.state === 'mismatch') parts.push('the manifest you received is not the one GitHub attested');
    if (bad) parts.push(`${bad} of ${n} ${n === 1 ? 'file' : 'files'} you received ${bad === 1 ? 'differs' : 'differ'} from the manifest`);
    return `Something does not match: ${parts.join(', and ')}.`;
  }
  const unfetched = err ? ` ${files(err)} could not be fetched.` : '';
  if (state === 'no-bundle') {
    return `The ${files(yes)} checked match the manifest, but no attestation is attached to it, so nothing here ties the manifest to GitHub.${unfetched}`;
  }
  const commit = a.state === 'ok' && a.prov.commit ? ` at commit ${a.prov.commit.slice(0, 7)}` : '';
  return `The ${files(yes)} checked match the manifest, and the manifest is the one GitHub attested when it deployed this site${commit}.${unfetched}`;
}

// ---- pieces -------------------------------------------------------------------------------

function Pill({ word }: { word: Word }) {
  return (
    <span className={styles.pill} data-state={word}>
      {word === 'running' || word === 'pending' ? <span className={styles.pillDot} aria-hidden /> : null}
      {WORD[word]}
    </span>
  );
}

// i is the row's place in the list; the rows fade up in that order on mount.
function Row({ id, i, title, word, children }: { id: string; i: number; title: string; word: Word; children: React.ReactNode }) {
  return (
    <li className={styles.row} data-testid={`verify-${id}`} data-state={word} style={{ '--i': i } as React.CSSProperties}>
      <div className={styles.rowHead}>
        <h3 className={styles.rowTitle}>{title}</h3>
        <Pill word={word} />
      </div>
      <div className={styles.body}>{children}</div>
    </li>
  );
}

function Fact({ k, children, mono = false }: { k: string; children: React.ReactNode; mono?: boolean }) {
  return (
    <div className={styles.fact}>
      <dt className={styles.factKey}>{k}</dt>
      <dd className={mono ? `${styles.factValue} ${styles.mono}` : styles.factValue}>{children}</dd>
    </div>
  );
}

function Ext({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} className={styles.link} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

const MATCH_WORD: Record<FileCheck['match'], string> = {
  pending: 'checking',
  yes: 'match',
  no: 'differs',
  absent: 'not in the manifest',
  error: 'could not fetch',
};

// A hash result stamps in; the word is keyed on the match so the stamp
// plays once, when the row leaves pending. Rows that were never pending
// (not in the manifest) do not stamp.
function stamps(m: FileCheck['match']): boolean {
  return m === 'yes' || m === 'no' || m === 'error';
}

function FileRows({ checks, testId }: { checks: FileCheck[]; testId: string }) {
  return (
    <ol className={styles.files} data-testid={testId}>
      {checks.map((c) => (
        <li key={c.path} className={styles.file} data-testid="verify-file" data-match={c.match}>
          <span className={styles.filePath}>{c.path}</span>
          <span className={styles.fileSize}>{c.bytes === null ? '' : fmtSize(c.bytes)}</span>
          <span key={c.match} className={styles.fileMatch} data-stamp={stamps(c.match) ? '' : undefined}>
            {MATCH_WORD[c.match]}
          </span>
        </li>
      ))}
    </ol>
  );
}

// ---- the component ---------------------------------------------------------------------------

export default function Verify() {
  const [manifest, setManifest] = useState<ManifestRow>({ state: 'pending' });
  const [attest, setAttest] = useState<AttestRow>({ state: 'pending' });
  const [rekor, setRekor] = useState<RekorRow>({ state: 'pending' });
  const [files, setFiles] = useState<FilesRow>({ state: 'pending', checks: [] });
  const [version, setVersion] = useState<VersionRow>({ state: 'pending' });
  const [all, setAll] = useState<AllRow>({ state: 'idle' });
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    let on = true;

    const run = async () => {
      if (typeof crypto === 'undefined' || !crypto.subtle) {
        setManifest({ state: 'error', reason: 'This browser does not offer SHA-256 to pages on this origin (a secure context is needed).' });
        return;
      }

      // 1. The manifest.
      const got = await fetchBytes(MANIFEST_PATH);
      if (!on) return;
      if (!got) {
        setManifest({ state: 'error', reason: 'The manifest could not be fetched.' });
        return;
      }
      if (got.status === 404) {
        setManifest({ state: 'missing' });
        return;
      }
      if (got.status < 200 || got.status >= 300) {
        setManifest({ state: 'error', reason: `The manifest answered HTTP ${got.status}.` });
        return;
      }
      let m: Manifest;
      let digest: string;
      try {
        digest = await sha256(got.buf);
        m = parseManifest(JSON.parse(new TextDecoder().decode(got.buf)));
      } catch (e) {
        if (!on) return;
        setManifest({ state: 'error', reason: e instanceof Error ? e.message : 'The manifest could not be read.' });
        return;
      }
      if (!on) return;
      setManifest({ state: 'ok', manifest: m, digest });

      // 2. The attestation. Its absence is noted and the files are still checked.
      let log: TlogEntry | null = null;
      const b = await fetchBytes(BUNDLE_PATH);
      if (!on) return;
      if (!b) setAttest({ state: 'error', reason: 'The attestation could not be fetched.' });
      else if (b.status === 404) setAttest({ state: 'missing' });
      else if (b.status < 200 || b.status >= 300) setAttest({ state: 'error', reason: `The attestation answered HTTP ${b.status}.` });
      else {
        try {
          const bundle: unknown = JSON.parse(new TextDecoder().decode(b.buf));
          const st = decodeStatement(bundle);
          const attested = attestedDigest(st);
          if (!attested) throw new Error('The statement names no SHA-256 for its subject.');
          log = tlog(bundle);
          setAttest({ state: attested === digest ? 'ok' : 'mismatch', attested, received: digest, prov: provenance(st), log });
        } catch (e) {
          setAttest({ state: 'error', reason: e instanceof Error ? e.message : 'The attestation could not be read.' });
        }
      }

      // 3. The transparency log, when the bundle names an entry.
      if (!log) setRekor({ state: 'none' });
      else {
        const entry = log;
        setRekor({ state: 'pending' });
        void (async () => {
          try {
            const res = await fetch(rekorEntryUrl(entry.logIndex), { cache: 'no-store' });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const json: unknown = await res.json();
            if (!on) return;
            setRekor(matchesLog(entry, json) ? { state: 'ok', log: entry } : { state: 'mismatch', log: entry });
          } catch {
            if (on) setRekor({ state: 'skip', log: entry });
          }
        })();
      }

      // 4. The files this page is made of.
      const paths = pickFiles(Object.keys(m.files), loadedPaths(), OWN_PATH);
      let checks = paths.map((p) => blankCheck(p, m));
      setFiles({ state: 'running', checks });
      const todo = checks.filter((c) => c.match === 'pending');
      await pool(todo, 4, async (c) => {
        const r = await checkOne(c);
        if (!on) return;
        checks = checks.map((x) => (x.path === r.path ? r : x));
        const snapshot = checks;
        setFiles({ state: 'running', checks: snapshot });
      });
      if (!on) return;

      const v = await fetchBytes('/version.json');
      if (!on) return;
      if (!v || v.status !== 200) setVersion({ state: 'missing' });
      else {
        try {
          const j = JSON.parse(new TextDecoder().decode(v.buf)) as { sha?: unknown };
          const sha = typeof j.sha === 'string' ? j.sha : '';
          setVersion(sha ? { state: m.sha && sha === m.sha ? 'same' : 'differs', sha } : { state: 'missing' });
        } catch {
          setVersion({ state: 'missing' });
        }
      }
      setFiles({ state: 'done', checks });
    };

    void run();
    return () => {
      on = false;
      alive.current = false;
    };
  }, []);

  // 5. Every file in the manifest, on request.
  const checkAll = useCallback(async () => {
    if (manifest.state !== 'ok' || all.state === 'running') return;
    const m = manifest.manifest;
    const list = Object.keys(m.files).map((p) => blankCheck(p, m));
    let done = 0;
    let bytes = 0;
    const results: FileCheck[] = [];
    setAll({ state: 'running', done: 0, total: list.length, bytes: 0 });
    await pool(list, 6, async (c) => {
      const r = await checkOne(c);
      if (!alive.current) return;
      results.push(r);
      done += 1;
      bytes += r.match === 'error' ? 0 : (r.bytes ?? 0);
      setAll({ state: 'running', done, total: list.length, bytes });
    });
    if (!alive.current) return;
    setAll({ state: 'done', checks: results, bytes });
  }, [manifest, all.state]);

  const state = overallOf(manifest, attest, files, all);
  const line = sentence(state, manifest, attest, files, all);

  useEffect(() => {
    if (state === 'ok') unlockDiscovery('verified');
  }, [state]);

  const manifestWord: Word = manifest.state;
  const attestWord: Word = attest.state;
  const rekorWord: Word = rekor.state;
  const filesWord: Word =
    files.state === 'pending' ? 'pending' : files.state === 'running' ? 'running' : files.checks.some((c) => c.match === 'no') ? 'mismatch' : 'ok';

  const bad = all.state === 'done' ? all.checks.filter((c) => c.match !== 'yes' && c.match !== 'absent') : [];

  // The meter under the progress line: bytes hashed so far over the
  // manifest's total, full once the run is over.
  const totalBytes = manifest.state === 'ok' ? manifest.manifest.bytes : 0;
  const hashed = all.state === 'idle' ? 0 : all.state === 'done' ? 1 : totalBytes > 0 ? Math.min(1, all.bytes / totalBytes) : 0;
  const meterScale = Math.round(hashed * 10000) / 10000;

  return (
    <div className={styles.verify}>
      <section className={styles.section} aria-labelledby="proof-h">
        <h2 id="proof-h" className={styles.h2}>
          The proof
        </h2>
        <p className={styles.line} data-testid="verify-state" data-state={state} aria-live="polite">
          <span className={styles.lineText}>{line}</span>
        </p>
        <ol className={styles.rows}>
          <Row id="manifest" i={0} title="The manifest" word={manifestWord}>
            {manifest.state === 'pending' ? (
              <p className={styles.summary}>Fetching {MANIFEST_PATH} and hashing it.</p>
            ) : manifest.state === 'missing' ? (
              <p className={styles.summary}>{NO_MANIFEST}</p>
            ) : manifest.state === 'error' ? (
              <p className={styles.summary}>{manifest.reason}</p>
            ) : (
              <>
                <p className={styles.summary}>
                  {MANIFEST_PATH} lists {manifest.manifest.count} files, {fmtMB(manifest.manifest.bytes)} in all, one SHA-256 each.
                </p>
                <dl className={styles.facts}>
                  <Fact k="Files">{manifest.manifest.count}</Fact>
                  <Fact k="Size">{fmtMB(manifest.manifest.bytes)}</Fact>
                  <Fact k="Commit" mono>
                    {manifest.manifest.sha ? <Ext href={commitUrl(manifest.manifest.sha)}>{manifest.manifest.sha.slice(0, 7)}</Ext> : 'not recorded'}
                  </Fact>
                  <Fact k="sha256, computed here" mono>
                    <Scramble text={manifest.digest} />
                  </Fact>
                </dl>
              </>
            )}
          </Row>

          <Row id="attestation" i={1} title="The attestation" word={attestWord}>
            {attest.state === 'pending' ? (
              <p className={styles.summary}>
                {manifest.state === 'pending' ? 'Waits for the manifest.' : `Fetching ${BUNDLE_PATH} and decoding its statement.`}
              </p>
            ) : attest.state === 'missing' ? (
              <p className={styles.summary}>
                The manifest is there, but the deploy workflow has not attached its attestation (the first deploy with this feature, or a
                local export).
              </p>
            ) : attest.state === 'error' ? (
              <p className={styles.summary}>{attest.reason}</p>
            ) : attest.state === 'mismatch' ? (
              <>
                <p className={styles.summary}>
                  The manifest you received is not the one GitHub attested. A deploy may be in flight, or the edge may still hold an older
                  copy, or something is wrong.
                </p>
                <dl className={styles.facts}>
                  <Fact k="Attested" mono>
                    <Scramble text={attest.attested} />
                  </Fact>
                  <Fact k="Received" mono>
                    <Scramble text={attest.received} />
                  </Fact>
                </dl>
              </>
            ) : (
              <>
                <p className={styles.summary}>
                  The statement names the manifest by its SHA-256, and it is the digest computed above. The statement says the deploy
                  workflow of this repository built it, on GitHub Actions; the signature over the statement is not checked here.
                </p>
                <dl className={styles.facts}>
                  <Fact k="Builder" mono>
                    {attest.prov.builder ?? 'not named'}
                  </Fact>
                  <Fact k="Workflow" mono>
                    {attest.prov.workflow ?? 'not named'}
                  </Fact>
                  <Fact k="Repository" mono>
                    {attest.prov.repository ? <Ext href={attest.prov.repository}>{attest.prov.repository.replace(/^https:\/\//, '')}</Ext> : 'not named'}
                  </Fact>
                  <Fact k="Commit" mono>
                    {attest.prov.commit ? <Ext href={commitUrl(attest.prov.commit)}>{attest.prov.commit.slice(0, 7)}</Ext> : 'not named'}
                  </Fact>
                  <Fact k="Run" mono>
                    {attest.prov.runUrl ? <Ext href={attest.prov.runUrl}>{attest.prov.runUrl.replace(/^https:\/\/github\.com\//, '')}</Ext> : 'not named'}
                  </Fact>
                  <Fact k="Log entry" mono>
                    {attest.log ? `${attest.log.logIndex}, integrated ${fmtUtc(attest.log.integratedTime)}` : 'none in the bundle'}
                  </Fact>
                  <Fact k="Subject digest" mono>
                    <Scramble text={attest.attested} />
                  </Fact>
                </dl>
              </>
            )}
          </Row>

          <Row id="rekor" i={2} title="The transparency log" word={rekorWord}>
            {rekor.state === 'pending' ? (
              <p className={styles.summary}>
                {attest.state === 'pending' ? 'Waits for the attestation.' : 'Asking rekor.sigstore.dev for the entry the bundle names.'}
              </p>
            ) : rekor.state === 'none' ? (
              <p className={styles.summary}>Without an attestation there is no log entry to look up.</p>
            ) : rekor.state === 'skip' ? (
              <p className={styles.summary}>
                The public log could not be reached from here just now. That is the network between you and rekor.sigstore.dev, not a
                failure of the site; the entry the bundle names is{' '}
                <Ext href={rekorSearchUrl(rekor.log.logIndex)}>{rekor.log.logIndex}</Ext>.
              </p>
            ) : rekor.state === 'mismatch' ? (
              <p className={styles.summary}>
                The log answered for index {rekor.log.logIndex}, but not with the time the bundle records; see{' '}
                <Ext href={rekorSearchUrl(rekor.log.logIndex)}>the entry on search.sigstore.dev</Ext>.
              </p>
            ) : (
              <p className={styles.summary}>
                Entry {rekor.log.logIndex} is in the public log, integrated {fmtUtc(rekor.log.integratedTime)}. The log confirms the
                index and the time; the inclusion proof itself is not checked here.{' '}
                <Ext href={rekorSearchUrl(rekor.log.logIndex)}>The entry on search.sigstore.dev</Ext>.
              </p>
            )}
          </Row>

          <Row id="received" i={3} title="The files you received" word={filesWord}>
            {files.state === 'pending' ? (
              <p className={styles.summary}>
                {manifest.state === 'pending'
                  ? 'Waits for the manifest.'
                  : 'This page, the scripts and styles it loaded, the search index and version.json, fetched again and hashed.'}
              </p>
            ) : (
              <>
                <p className={styles.summary} data-testid="verify-files-summary">
                  {summarize(files.checks)}
                </p>
                <FileRows checks={files.checks} testId="verify-files" />
                <p className={styles.summary} data-testid="verify-version" data-state={version.state}>
                  {version.state === 'pending'
                    ? files.state === 'done'
                      ? ''
                      : 'Then version.json, for the commit being served.'
                    : version.state === 'missing'
                      ? 'version.json did not name a commit, so the version being served could not be compared with the manifest.'
                      : version.state === 'same'
                        ? `version.json says commit ${version.sha.slice(0, 7)}, the same one the manifest describes.`
                        : `version.json says commit ${version.sha.slice(0, 7)} while the manifest describes ${manifest.state === 'ok' && manifest.manifest.sha ? manifest.manifest.sha.slice(0, 7) : 'another'}: a newer or older version is being served than the manifest describes, which happens for a few minutes around a deploy.`}
                </p>
              </>
            )}
          </Row>
        </ol>
      </section>

      <section className={styles.section} aria-labelledby="all-h">
        <div className={styles.top}>
          <h2 id="all-h" className={styles.h2}>
            Every file
          </h2>
          <button
            type="button"
            className={styles.button}
            data-testid="verify-all"
            onClick={() => void checkAll()}
            disabled={manifest.state !== 'ok' || all.state === 'running'}
            aria-label="Check every file in the manifest"
          >
            {all.state === 'running' ? 'Checking' : all.state === 'done' ? 'Check again' : 'Check every file'}
          </button>
        </div>
        <p className={styles.foot}>
          {manifest.state === 'ok'
            ? `The rows above are the files this page is made of. This fetches all ${manifest.manifest.count} files in the manifest, about ${fmtMB(manifest.manifest.bytes)}, six at a time, and hashes each one here.`
            : 'Once the manifest is read, every file it lists can be fetched and hashed here.'}
        </p>
        <p className={styles.progress} data-testid="verify-progress" data-state={all.state} aria-live="polite">
          {all.state === 'idle'
            ? manifest.state === 'ok'
              ? 'Not run.'
              : ''
            : all.state === 'running'
              ? `${all.done} of ${all.total}, ${fmtMB(all.bytes)}`
              : `${summarize(all.checks)} ${fmtMB(all.bytes)} fetched.`}
        </p>
        <span className={styles.meter} data-off={manifest.state === 'ok' ? undefined : ''} aria-hidden>
          <span className={styles.meterFill} data-testid="verify-progress-bar" style={{ transform: `scaleX(${meterScale})` }} />
        </span>
        {bad.length ? <FileRows checks={bad} testId="verify-all-files" /> : null}
      </section>

      <section className={styles.section} aria-labelledby="stops-h">
        <h2 id="stops-h" className={styles.h2}>
          Where this stops
        </h2>
        <div className={styles.prose}>
          <p>
            This page checks two things: that the files your browser received hash to what the manifest says, and that the
            manifest hashes to the digest named in the attestation. It reads the statement inside the bundle and shows who it says
            built what, and it asks the public log whether the entry the bundle names is there.
          </p>
          <p>
            It does not check the signature over that statement, the certificate Fulcio issued to the workflow, or the inclusion
            proof in the log. Those need the Sigstore trust root and a real verifier, which is what the GitHub CLI is. The whole
            chain, from these bytes to the workflow that signed them, is one command:
          </p>
          <pre className={styles.pre} tabIndex={0}>
            <code className={styles.code}>{VERIFY_COMMAND}</code>
          </pre>
          <p>
            Nothing on this page is sent anywhere. The files are fetched from this origin, hashed here, and compared here; the one
            request that leaves is the lookup of the log entry at rekor.sigstore.dev, which carries the index and nothing about you.
            The manifest is written by{' '}
            <Ext href="https://github.com/sbmagar13/sbmagar13.github.io/blob/main/scripts/integrity.mjs">scripts/integrity.mjs</Ext> at
            the end of the build, and the deploy that ships it is on{' '}
            <Link href="/status/" className={styles.link}>
              the status page
            </Link>
            .
          </p>
        </div>
      </section>
    </div>
  );
}
