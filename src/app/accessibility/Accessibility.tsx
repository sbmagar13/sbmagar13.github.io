'use client';

// /accessibility: the statement, with its numbers measured rather than
// claimed. The target is stated once; what follows comes from the newest
// quality run (scripts/quality.mjs, kept on the quality branch), fetched in
// the browser. Until it arrives, the snapshot taken at build time is what
// shows, and the page says which it is. Nothing here reads the clock or the
// network in render, so the server and the first client render agree.

import { useEffect, useState } from 'react';
import Link from '@/components/Site/Link';
import {
  QUALITY_WORKFLOW_URL,
  REPO,
  ago,
  axeTotal,
  latestQuality,
  type AxeSummary,
  type LighthouseScore,
  type QualityLog,
} from '@/lib/status';
import { loadQuality } from '@/lib/statusLive';
import type { QualitySummary } from '../status/Status';
import shared from '../status/status.module.css';
import styles from './accessibility.module.css';

const ISSUES_PAGE = `https://github.com/${REPO}/issues`;
const EMAIL = 'sagar@sagarbudhathoki.com';
// Deque's page for each axe rule, by rule id.
const AXE_RULES = 'https://dequeuniversity.com/rules/axe/4.10';

const PAGE_NAME: Record<string, string> = {
  '/': 'Home',
  '/work/': 'Work',
  '/play/': 'Play',
  '/learn/': 'Learn',
  '/status/': 'Status',
  '/trace/': 'Trace',
};

const IMPACTS = ['critical', 'serious', 'moderate', 'minor'] as const;

const UTC = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
  hourCycle: 'h23',
});

// The newest run, whichever source it came from: the live log has full
// scores, the build snapshot may have partial ones.
interface Run {
  sha: string | null;
  at: string;
  lighthouse: Record<string, Partial<LighthouseScore>>;
  axe: AxeSummary | null;
}

type LogState = 'snapshot' | 'live' | 'missing' | 'failed';

/** "Home, Work and Play". */
function list(xs: string[]): string {
  if (xs.length <= 1) return xs.join('');
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

function Tile({ k, value, note, testId }: { k: string; value: React.ReactNode; note?: React.ReactNode; testId: string }) {
  return (
    <li className={shared.tile} data-testid={testId}>
      <span className={shared.tileKey}>{k}</span>
      <span className={shared.tileValue}>{value}</span>
      {note ? <span className={shared.tileNote}>{note}</span> : null}
    </li>
  );
}

function source(run: Run | null, state: LogState, when: string): string {
  if (!run) {
    if (state === 'missing' || state === 'live') return 'Not measured yet. The first measurement runs after the next deploy.';
    if (state === 'failed') return 'The quality log could not be fetched just now, and the last build had no measurement to keep.';
    return 'Waiting for the quality log.';
  }
  const at = `Measured ${when}${run.sha ? `, against the live site at ${run.sha.slice(0, 7)}` : ''}.`;
  if (state === 'live') return `Live from the quality log. ${at}`;
  if (state === 'failed') return `The quality log could not be fetched just now; this is the snapshot from the last build. ${at}`;
  if (state === 'missing') return `The quality log has no measurement yet; this is the snapshot from the last build. ${at}`;
  return `From the last build until the log arrives. ${at}`;
}

export default function Accessibility({ snapshot }: { snapshot: QualitySummary | null }) {
  const [quality, setQuality] = useState<QualityLog | null>(null);
  const [state, setState] = useState<LogState>('snapshot');
  // 0 until mounted: the server and the first client render print UTC
  // times, and relative times take over once the clock has been read.
  const [now, setNow] = useState(0);
  const mounted = now > 0;

  useEffect(() => {
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    let on = true;
    void loadQuality().then((q) => {
      if (!on) return;
      if (q === 'missing') setState('missing');
      else if (q) {
        setQuality(q);
        setState('live');
      } else setState('failed');
    });
    return () => {
      on = false;
    };
  }, []);

  const run: Run | null = latestQuality(quality) ?? snapshot;
  const pages = run ? Object.keys(run.lighthouse) : [];
  const scores = pages.map((p) => run?.lighthouse[p]?.a11y ?? null).filter((x): x is number => x !== null);
  const lowest = scores.length ? Math.min(...scores) : null;
  const axe = run?.axe ?? null;
  const total = axeTotal(axe);
  const split = axe && total ? IMPACTS.filter((k) => axe.violations[k]).map((k) => `${axe.violations[k]} ${k}`) : [];
  const when = run ? (mounted ? ago(Date.parse(run.at), now) : `${UTC.format(Date.parse(run.at))} UTC`) : '';

  return (
    <div className={styles.statement}>
      <section className={shared.section} aria-labelledby="target-h" data-testid="a11y-target">
        <h2 id="target-h" className={shared.h2}>
          The target
        </h2>
        <div className={shared.prose}>
          <p>The target is WCAG 2.1 at level AA, across the whole site, not a chosen few pages.</p>
          <p>
            In plain terms it asks for this. Everything on a page can be taken in by more than one sense: images
            carry text, colour is never the only signal, and text stays legible when it is enlarged. Everything can
            be reached and used from a keyboard alone, with a visible focus that is never trapped, and nothing moves
            or flashes in a way a visitor cannot stop. Pages read in a predictable order, in plain language, with
            controls that behave the same everywhere, in markup sound enough that browsers and assistive technology
            agree on what is there.
          </p>
          <p>
            The site is built with keyboard use, screen readers, reduced motion, a day and a night theme on the same
            paper and ink tokens, and phones in mind. Both themes are meant to hold AA contrast; the grader checks one
            of them per run, as the section on how it is checked explains.
          </p>
          <p>
            A target is not a result. What follows is what the grader found on the live site after the last deploy,
            whatever it found.
          </p>
        </div>
      </section>

      <section className={shared.section} aria-labelledby="found-h">
        <h2 id="found-h" className={shared.h2}>
          What the grader found
        </h2>
        {run ? (
          <>
            <ul className={`${shared.tiles} ${styles.three}`} data-cascade="" data-testid="a11y-measured">
              <Tile
                k="Pages checked"
                testId="a11y-pages"
                value={axe ? axe.pages : 'not run'}
                note={
                  axe
                    ? `every page in the sitemap, after the last deploy${axe.failed ? `; ${axe.failed} could not be checked` : ''}`
                    : 'the axe pass did not run'
                }
              />
              <Tile
                k="Lighthouse accessibility, lowest page"
                testId="a11y-lowest"
                value={lowest === null ? 'none' : lowest}
                note={pages.length ? `across ${list(pages.map((p) => PAGE_NAME[p] ?? p))}` : 'no page was scored'}
              />
              <Tile
                k="axe findings"
                testId="a11y-findings"
                value={total === null ? 'not run' : total}
                note={axe ? (split.length ? split.join(', ') : 'none') : 'the axe pass did not run'}
              />
            </ul>
            {axe && axe.items.length ? (
              <>
                <p className={styles.intro}>
                  Every finding from the last pass, worst first. Each rule id links to its description at Deque
                  University; each path is the page it was found on.
                </p>
                <ul className={styles.items} data-testid="a11y-items">
                  {axe.items.map((i, n) => (
                    <li key={`${i.path}-${i.id}-${n}`} className={styles.item}>
                      <span className={styles.impact} data-impact={i.impact}>
                        {i.impact || 'unknown'}
                      </span>
                      <a href={`${AXE_RULES}/${i.id}`} className={styles.rule} target="_blank" rel="noopener noreferrer">
                        {i.id}
                      </a>
                      <span className={styles.where}>
                        on{' '}
                        <Link href={i.path} className={shared.link}>
                          <code className={styles.path}>{i.path}</code>
                        </Link>
                        , {i.nodes} {i.nodes === 1 ? 'element' : 'elements'}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className={styles.none} data-testid="a11y-items">
                {axe ? 'No findings on the last pass.' : 'The axe pass did not run, so there is no list to show.'}
              </p>
            )}
          </>
        ) : (
          <p className={shared.foot} data-testid="a11y-measured" data-empty="">
            Nothing to show yet: there is no measurement to draw from.
          </p>
        )}
        <p className={shared.foot} data-testid="a11y-source">
          {source(run, state, when)} The same run is shown in the Quality section of{' '}
          <Link href="/status" className={shared.link}>
            the status page
          </Link>
          .
        </p>
      </section>

      <section className={shared.section} aria-labelledby="how-h">
        <h2 id="how-h" className={shared.h2}>
          How it is checked
        </h2>
        <div className={shared.prose}>
          <p>
            After every deploy,{' '}
            <a href={QUALITY_WORKFLOW_URL} className={shared.link} target="_blank" rel="noopener noreferrer">
              the quality workflow
            </a>{' '}
            waits for the new version to be live and measures it from a GitHub-hosted runner. Lighthouse runs its
            accessibility audit on six pages, home, work, play, learn, status and trace, in its mobile profile.
            axe-core runs on every page of the sitemap with the WCAG 2.0 A, WCAG 2.0 AA, WCAG 2.1 AA and
            best-practice rule sets, in a real browser with reduced motion requested, so the pages are graded at
            rest rather than half way through a fade. The result is kept on a branch of the repository and shown in
            the Quality section of{' '}
            <Link href="/status" className={shared.link}>
              the status page
            </Link>{' '}
            and here.
          </p>
          <p>
            The page boots into the day or the night theme from the clock, so each run checks the contrast of one
            theme, whichever the hour on the runner picks. Over many deploys both get seen; a single run does not
            check both.
          </p>
          <p>
            A Lighthouse accessibility score under 100 on any measured page, or a critical or serious axe finding
            anywhere in the sitemap, opens an issue labelled quality, and the first clean run closes it. Moderate and
            minor findings are listed above and stay listed, but do not open an issue.
          </p>
          <p>
            Automated checks see the markup, not the meaning. They cannot tell whether an alt text says the right
            thing, whether the focus order makes sense, whether a heading describes what follows, or how much a page
            asks of a reader. Those are reviewed by hand when pages change, and nothing on this page counts them as
            measured.
          </p>
        </div>
      </section>

      <section className={shared.section} aria-labelledby="limits-h">
        <h2 id="limits-h" className={shared.h2}>
          Known limits
        </h2>
        <div className={shared.prose}>
          <p>
            The terminal page is a real terminal emulator, xterm.js, driven from the keyboard, with a separate input
            bar on phones. Its screen is drawn for the eye and is not exposed to a screen reader in any useful order;
            its screen reader mode is off. axe visits the page, since it is in the sitemap, but it grades the markup
            around the terminal, not what the terminal prints. Everything the terminal can show is also on the
            ordinary pages, which is where a screen reader should go.
          </p>
          <p>
            The 3D page is the previous front door, a Three.js walk through server racks drawn in WebGL. It is
            decorative: the projects and skills it shows are on the work and resume pages as text, and nothing lives
            only there.
          </p>
          <p>
            The games are played from the keyboard as well as the pointer, and each shows its keys where there is a
            keyboard, but they are games: some are timed, most are visual, and none is meant to be read out. They are
            a place to play, not the place to learn what this site is about.
          </p>
          <p>
            The PDF resume is printed from the HTML resume page by headless Chrome, so its text is real text rather
            than a scanned image, but a PDF is never graded here. The HTML page at{' '}
            <Link href="/resume" className={shared.link}>
              /resume
            </Link>{' '}
            is the accessible version and the one the grader visits.
          </p>
        </div>
      </section>

      <section className={shared.section} aria-labelledby="report-h">
        <h2 id="report-h" className={shared.h2}>
          Report a problem
        </h2>
        <div className={shared.prose}>
          <p>
            If something on this site does not work for you, write to{' '}
            <a href={`mailto:${EMAIL}`} className={`${shared.link} ${styles.mono}`}>
              {EMAIL}
            </a>{' '}
            with the page and what happened, or{' '}
            <a href={ISSUES_PAGE} className={shared.link} target="_blank" rel="noopener noreferrer">
              open an issue on the repository
            </a>
            . Expect a reply within a few days.
          </p>
          <p>
            This is a personal site and falls under no accessibility law, so this page is a promise and a set of
            measurements, not a compliance document.
          </p>
        </div>
      </section>
    </div>
  );
}
