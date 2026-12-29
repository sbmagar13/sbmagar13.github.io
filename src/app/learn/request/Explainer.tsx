'use client';

// The live half of "This page, timed": a waterfall read from the browser's
// own Navigation Timing entry, a strip that follows the reader through the
// sections, a "Measure again" fetch with its own timing, and the Step
// sections that print the visitor's number for each phase. The prose lives
// in page.tsx and comes in as children. Everything here renders a quiet
// placeholder on the server and fills in after mount, so there is nothing
// to mismatch.

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { SectionTitle } from '@/components/Site/Page';
import shared from '@/components/Learn/learn.module.css';
import play from '@/components/Play/play.module.css';
import styles from './explainer.module.css';
import { AGAIN_PHASES, PHASES, SECTIONS, phasesOf, type PhaseId, type SectionId } from './content';
import {
  KIND_LABEL,
  PENDING,
  axisFor,
  buildReading,
  deliveryLabel,
  describeAgain,
  describeNavigation,
  fmtBytes,
  fmtMs,
  navTypeLabel,
  pct,
  phaseLabel,
  protocolLabel,
  rowValue,
  sectionNote,
  sectionValue,
  spanOf,
  totalMs,
  type Axis,
  type Reading,
  type ResourceSummary,
  type Timing,
} from './logic';

// --- reading the browser --------------------------------------------------------

type AnyEntry = PerformanceResourceTiming & Partial<PerformanceNavigationTiming> & { deliveryType?: string };

function copyTiming(e: AnyEntry): Timing {
  return {
    name: e.name,
    startTime: e.startTime,
    redirectStart: e.redirectStart,
    redirectEnd: e.redirectEnd,
    fetchStart: e.fetchStart,
    domainLookupStart: e.domainLookupStart,
    domainLookupEnd: e.domainLookupEnd,
    connectStart: e.connectStart,
    secureConnectionStart: e.secureConnectionStart,
    connectEnd: e.connectEnd,
    requestStart: e.requestStart,
    responseStart: e.responseStart,
    responseEnd: e.responseEnd,
    domContentLoadedEventEnd: e.domContentLoadedEventEnd,
    loadEventEnd: e.loadEventEnd,
    transferSize: e.transferSize,
    encodedBodySize: e.encodedBodySize,
    decodedBodySize: e.decodedBodySize,
    nextHopProtocol: e.nextHopProtocol,
    type: e.type,
    redirectCount: e.redirectCount,
    deliveryType: e.deliveryType ?? '',
    initiatorType: e.initiatorType,
    duration: e.duration,
  };
}

function readNavigation(): Timing | null {
  try {
    const e = performance.getEntriesByType('navigation')[0] as AnyEntry | undefined;
    return e ? copyTiming(e) : null;
  } catch {
    return null;
  }
}

// Everything the page asked for, minus our own "Measure again" fetches.
function readResources(pageUrl: string): Timing[] {
  try {
    return (performance.getEntriesByType('resource') as AnyEntry[])
      .filter((e) => !(e.initiatorType === 'fetch' && e.name === pageUrl))
      .map(copyTiming);
  } catch {
    return [];
  }
}

// The resource entry for a fetch we just made. It lands a moment after the
// promise resolves, so poll briefly.
async function findFetchEntry(url: string, mark: number): Promise<Timing | null> {
  for (let i = 0; i < 20; i++) {
    const hits = (performance.getEntriesByType('resource') as AnyEntry[]).filter(
      (e) => e.name === url && e.initiatorType === 'fetch' && e.startTime >= mark - 5,
    );
    const hit = hits[hits.length - 1];
    if (hit && hit.responseEnd > 0) return copyTiming(hit);
    await new Promise((r) => setTimeout(r, 50));
  }
  return null;
}

function here() {
  return { pathname: location.pathname, origin: location.origin };
}

// --- shared state ---------------------------------------------------------------

interface Ctx {
  reading: Reading;
  active: SectionId | null;
  onIntersect: (id: SectionId, on: boolean, top: number) => void;
}

const Context = createContext<Ctx | null>(null);

interface Again {
  status: 'idle' | 'running' | 'ok' | 'failed';
  reading: Reading | null;
  runs: number;
}

const SECTION_TITLES: Record<SectionId, string> = {
  dns: 'DNS',
  tcp: 'TCP handshake',
  tls: 'TLS handshake',
  ttfb: 'Request and first byte',
  download: 'Download',
  parse: 'Parse and paint',
};

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

// --- the component ----------------------------------------------------------------

export default function Explainer({ children }: { children: ReactNode }) {
  const [reading, setReading] = useState<Reading>(PENDING);
  const [active, setActive] = useState<SectionId | null>(null);
  const [spoken, setSpoken] = useState('');
  const [again, setAgain] = useState<Again>({ status: 'idle', reading: null, runs: 0 });

  useEffect(() => {
    // The first thing this component does on the client, so a fair mark
    // for "the script woke up".
    const hydratedAt = performance.now();
    const where = here();
    const pageUrl = location.href.split('#')[0];
    try {
      performance.setResourceTimingBufferSize(1000);
    } catch {
      // older browser, the default buffer will do
    }
    const onFull = () => {
      try {
        performance.setResourceTimingBufferSize(4000);
      } catch {
        // ignore
      }
    };
    performance.addEventListener('resourcetimingbufferfull', onFull);

    let fcp: number | null = null;
    let announced = false;
    const read = () => {
      const r = buildReading(readNavigation(), readResources(pageUrl), fcp, hydratedAt, where);
      setReading(r);
      if (announced) return;
      if (r.status === 'ok' && spanOf(r.spans, 'load')?.pending === false) {
        announced = true;
        setSpoken(describeNavigation(r));
      } else if (r.status === 'missing') {
        announced = true;
        setSpoken('Your browser did not expose Navigation Timing for this page, so there are no numbers to draw.');
      }
    };

    let observer: PerformanceObserver | null = null;
    try {
      observer = new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (e.name === 'first-contentful-paint') {
            fcp = e.startTime;
            read();
          }
        }
      });
      observer.observe({ type: 'paint', buffered: true });
    } catch {
      observer = null;
    }

    read();
    const timers: number[] = [];
    // loadEventEnd is written after the load handlers finish, so read on
    // the next tick, and once more when the fonts have had time to land.
    const settle = () => {
      timers.push(window.setTimeout(read, 0), window.setTimeout(read, 1500));
    };
    if (document.readyState === 'complete') settle();
    else window.addEventListener('load', settle, { once: true });

    return () => {
      observer?.disconnect();
      window.removeEventListener('load', settle);
      performance.removeEventListener('resourcetimingbufferfull', onFull);
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const measureAgain = useCallback(async () => {
    const url = location.href.split('#')[0];
    const mark = performance.now();
    setAgain((a) => ({ ...a, status: 'running' }));
    try {
      const res = await fetch(url, { cache: 'reload', credentials: 'same-origin' });
      await res.arrayBuffer();
      const entry = await findFetchEntry(url, mark);
      const r = entry ? buildReading(entry, [], null, null, here()) : null;
      setAgain((a) => ({ status: 'ok', reading: r, runs: a.runs + 1 }));
      setSpoken(describeAgain(entry));
    } catch {
      setAgain((a) => ({ ...a, status: 'failed' }));
      setSpoken('The fetch failed, so there is nothing new to show. You may be offline; try again when you are back.');
    }
  }, []);

  const onIntersect = useCallback((id: SectionId, on: boolean, top: number) => {
    setActive((prev) => {
      if (on) return id;
      // It left the reading band downwards (we scrolled up): hand the
      // highlight back to the section before it.
      if (prev === id && top > 0) {
        const i = SECTIONS.indexOf(id);
        return i > 0 ? SECTIONS[i - 1] : null;
      }
      return prev;
    });
  }, []);

  const nav = reading.nav;
  const far = Math.max(totalMs(reading.spans), reading.fcp ?? 0, reading.hydratedAt ?? 0);
  const axis = axisFor(far);
  const activePhases = active ? phasesOf(active) : [];
  const ok = reading.status === 'ok' && nav !== null;
  const pendingText = reading.status === 'pending' ? '...' : 'not available';

  return (
    <Context.Provider value={{ reading, active, onIntersect }}>
      <figure className={`${shared.figure} ${styles.figure}`} aria-labelledby="waterfall-title">
        <p id="waterfall-title" className={styles.figureTitle}>
          Your load, phase by phase
        </p>

        <dl className={styles.facts}>
          <dt>Protocol</dt>
          <dd>{ok ? protocolLabel(nav.nextHopProtocol) : pendingText}</dd>
          <dt>HTML</dt>
          <dd>
            {ok && nav.encodedBodySize > 0 ? (
              <>
                <span className={shared.value}>{fmtBytes(nav.encodedBodySize)}</span> compressed,{' '}
                <span className={shared.value}>{fmtBytes(nav.decodedBodySize)}</span> unpacked
                {nav.transferSize > 0 ? (
                  <>
                    , <span className={shared.value}>{fmtBytes(nav.transferSize)}</span> on the wire with headers
                  </>
                ) : null}
              </>
            ) : ok ? (
              'size not disclosed'
            ) : (
              pendingText
            )}
          </dd>
          <dt>Arrived by</dt>
          <dd>
            {ok ? navTypeLabel(nav.type) : pendingText}
            {ok && nav.redirectCount ? `, after ${plural(nav.redirectCount, 'redirect')}` : ''}
          </dd>
          <dt>Served from</dt>
          <dd>{ok ? deliveryLabel(reading.delivery) : pendingText}</dd>
        </dl>

        {reading.status === 'missing' ? (
          <p className={styles.hint}>
            Your browser did not expose Navigation Timing for this page, so there are no numbers to draw. The
            explanation below still stands.
          </p>
        ) : null}
        {reading.foreignPath ? (
          <p className={styles.hint}>
            You arrived by a link inside this site, so these numbers belong to the page you first opened,{' '}
            <code>{reading.foreignPath}</code>. The browser loaded that document once and has swapped content in since.
            Measure again, below, fetches this page itself.
          </p>
        ) : null}

        <Rows
          reading={reading}
          ids={PHASES.map((p) => p.id)}
          axis={axis}
          active={activePhases}
          markers={[
            { label: 'First paint', at: reading.fcp },
            { label: 'Script awake', at: reading.hydratedAt },
          ]}
        />

        <noscript>
          <p className={shared.figureCaption}>
            The numbers need this page&apos;s script to read them. With scripts off, the explanation below still
            stands.
          </p>
        </noscript>

        <div className={styles.again}>
          <div className={styles.againRow}>
            <button type="button" className={play.btn} onClick={measureAgain} disabled={again.status === 'running'}>
              {again.status === 'running' ? 'Measuring' : 'Measure again'}
            </button>
            <span className={styles.hintInline}>Fetches this page once more, past the cache, and reads its timing.</span>
          </div>
          {again.status === 'ok' && again.reading ? (
            <div className={styles.againChart} data-testid="again">
              <p className={styles.againTitle}>Just now, a fetch of this same page{again.runs > 1 ? ` (run ${again.runs})` : ''}:</p>
              <Rows
                reading={again.reading}
                ids={AGAIN_PHASES}
                axis={axisFor(totalMs(again.reading.spans))}
                active={activePhases}
                markers={[]}
              />
            </div>
          ) : null}
          <p className={styles.status} role="status" data-testid="spoken">
            {spoken}
          </p>
        </div>

        <figcaption className={shared.figureCaption}>
          Read from <code>performance.getEntriesByType(&apos;navigation&apos;)</code> in your browser, relative to the
          moment it started the navigation. The bars share one time axis, so the gaps between them are real.
        </figcaption>
      </figure>

      {ok && reading.resources ? <RestOfLoad s={reading.resources} /> : null}

      <div className={styles.steps}>
        {ok ? <Strip reading={reading} active={active} /> : null}
        {children}
      </div>
    </Context.Provider>
  );
}

// --- the rows -------------------------------------------------------------------------

interface Marker {
  label: string;
  at: number | null;
}

function Rows({
  reading,
  ids,
  axis,
  active,
  markers,
}: {
  reading: Reading;
  ids: PhaseId[];
  axis: Axis;
  active: PhaseId[];
  markers: Marker[];
}) {
  const ready = reading.status === 'ok';
  return (
    <div className={styles.chart}>
      <ol className={styles.rows}>
        {ids.map((id) => {
          const span = spanOf(reading.spans, id);
          const val = rowValue(reading, id);
          const phase = PHASES.find((p) => p.id === id);
          const isActive = active.includes(id);
          const left = span ? pct(span.start, axis.max) : 0;
          const width = span ? pct(span.end - span.start, axis.max) : 0;
          const label = phase?.label ?? id;
          return (
            <li key={id} className={`${styles.row} ${isActive ? styles.rowActive : ''}`} data-phase={id}>
              {phase?.section ? (
                <a href={`#${phase.section}`} className={styles.rowLabel}>
                  {label}
                </a>
              ) : (
                <span className={styles.rowLabel}>{label}</span>
              )}
              <div className={styles.track} aria-hidden="true">
                {ready && span && span.end > span.start ? (
                  <span className={styles.bar} style={{ left: `${left}%`, width: `${width}%` }} />
                ) : null}
              </div>
              <span className={`${shared.value} ${styles.rowValue} ${val.muted ? styles.rowMuted : ''}`} data-value={id}>
                {val.text}
              </span>
            </li>
          );
        })}
        {markers.map((m) =>
          m.at !== null ? (
            <li key={m.label} className={styles.row}>
              <span className={styles.rowLabel}>{m.label}</span>
              <div className={styles.track} aria-hidden="true">
                <span className={styles.tick} style={{ left: `${pct(m.at, axis.max)}%` }} />
              </div>
              <span className={`${shared.value} ${styles.rowValue}`}>{fmtMs(m.at)}</span>
            </li>
          ) : null,
        )}
      </ol>
      <div className={`${styles.row} ${styles.axisRow}`} aria-hidden="true">
        <span />
        <div className={styles.axisTrack}>
          {axis.ticks.map((t, i) => (
            <span
              key={t}
              className={styles.axisTick}
              style={{ left: `${pct(t, axis.max)}%` }}
              data-edge={i === 0 ? 'start' : i === axis.ticks.length - 1 ? 'end' : undefined}
            >
              {i === 0 ? '0' : fmtMs(t)}
            </span>
          ))}
        </div>
        <span />
      </div>
    </div>
  );
}

// --- the rest of the load --------------------------------------------------------------

function RestOfLoad({ s }: { s: ResourceSummary }) {
  const hosts = s.thirdParty.hosts.join(', ');
  return (
    <figure className={`${shared.figure} ${styles.figure}`} aria-labelledby="rest-title">
      <p id="rest-title" className={styles.figureTitle}>
        The rest of the load
      </p>
      <table className={shared.table}>
        <thead>
          <tr>
            <th scope="col">Kind</th>
            <th scope="col">Files</th>
            <th scope="col">Bytes</th>
            <th scope="col">Last one done</th>
          </tr>
        </thead>
        <tbody>
          {s.kinds.map((k) => (
            <tr key={k.kind}>
              <td>{KIND_LABEL[k.kind]}</td>
              <td className={shared.num}>{k.count}</td>
              <td className={shared.num}>{k.bytes > 0 ? fmtBytes(k.bytes) : 'not disclosed'}</td>
              <td className={shared.num}>{fmtMs(k.end)}</td>
            </tr>
          ))}
          {s.kinds.length === 0 ? (
            <tr>
              <td colSpan={4}>No other files were recorded.</td>
            </tr>
          ) : null}
        </tbody>
      </table>
      <figcaption className={shared.figureCaption}>
        {s.count > 0
          ? `${plural(s.count, 'file')} besides the HTML, ${fmtBytes(s.bytes)} across the network, the last of them done ${fmtMs(s.lastEnd)} after the start. `
          : ''}
        {s.thirdParty.count > 0
          ? `${plural(s.thirdParty.count, 'request')} went to other hosts: ${hosts}. `
          : 'Every request went to this origin. '}
        {s.undisclosed > 0
          ? `${plural(s.undisclosed, 'file')} reported no byte count; a file from your cache, or from another host, shows as zero.`
          : ''}
      </figcaption>
    </figure>
  );
}

// --- the strip that follows the reader --------------------------------------------------

function Strip({ reading, active }: { reading: Reading; active: SectionId | null }) {
  const segs = reading.spans.filter((s) => s.end > s.start);
  const phases = active ? phasesOf(active) : [];
  const values: { id: PhaseId; label: string; value: string }[] = active
    ? phases.map((p) => ({ id: p, label: phaseLabel(p), value: rowValue(reading, p).text }))
    : [{ id: 'load', label: 'Whole load', value: fmtMs(totalMs(reading.spans)) }];
  return (
    <div className={styles.strip} aria-hidden="true" data-testid="strip" data-active={active ?? ''}>
      <div className={styles.stripBar}>
        {segs.map((s) => (
          <span
            key={s.id}
            className={`${styles.seg} ${phases.includes(s.id) ? styles.segActive : ''}`}
            style={{ flexGrow: s.end - s.start, flexBasis: 0 }}
          />
        ))}
      </div>
      <p className={styles.stripText}>
        <span>{active ? SECTION_TITLES[active] : 'Your load'}</span>
        <span className={styles.stripValues}>
          {values.map((v) => (
            <span key={v.id} className={styles.stripValues}>
              <span>{v.label}</span>
              <span className={shared.value}>{v.value}</span>
            </span>
          ))}
        </span>
      </p>
    </div>
  );
}

// --- one section of the step-through ------------------------------------------------------

export function Step({ id, title, children }: { id: SectionId; title: string; children: ReactNode }) {
  const ctx = useContext(Context);
  const ref = useRef<HTMLElement>(null);
  const onIntersect = ctx?.onIntersect;

  useEffect(() => {
    const el = ref.current;
    if (!el || !onIntersect || typeof IntersectionObserver === 'undefined') return;
    // A thin band at 40% of the viewport: whichever section crosses it is
    // the one being read.
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) onIntersect(id, e.isIntersecting, e.boundingClientRect.top);
      },
      { rootMargin: '-40% 0px -59% 0px', threshold: 0 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [id, onIntersect]);

  const reading = ctx?.reading ?? PENDING;
  const value = sectionValue(reading, id);
  const note = sectionNote(reading, id);
  const isActive = ctx?.active === id;

  return (
    <section
      ref={ref}
      id={id}
      className={`${styles.step} ${isActive ? styles.stepActive : ''}`}
      aria-labelledby={`${id}-title`}
    >
      <SectionTitle id={`${id}-title`}>
        {title}
        <span className={`${shared.value} ${styles.headValue}`} data-section-value={id}>
          <span className={play.srOnly}>, yours: </span>
          {value}
        </span>
      </SectionTitle>
      <div className={shared.prose}>{children}</div>
      {note ? (
        <p className={styles.note} data-note={id}>
          {note}
        </p>
      ) : null}
    </section>
  );
}
