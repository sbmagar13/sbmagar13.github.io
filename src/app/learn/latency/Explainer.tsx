'use client';

// The ladder: a log scale from one nanosecond to one second with the
// published rungs on it, and the visitor's own round trips drawn in signal
// as they land. One switch stretches every value to human scale. The
// arithmetic and the row placement live in logic.ts; this file is state
// and drawing.

import { useState, type CSSProperties } from 'react';
import { measureAgain, useLatency, useVisitor, clock } from '@/components/Site/visitor';
import { useWidth } from '@/components/Play/hooks';
import shared from '@/components/Learn/learn.module.css';
import play from '@/components/Play/play.module.css';
import styles from './explainer.module.css';
import { FIBRE_KM_PER_S, REGIONS, RUNGS, SAME_PLACE_KM, rung } from './content';
import { decades, fibreBetween, fmtHuman, fmtKm, fmtNs, layoutLadder, type LadderItem } from './logic';

interface Drawn extends LadderItem {
  label: string;
  sub?: string;
  live: boolean;
}

const COMPACT_MAX = 479;

export default function Explainer() {
  const [human, setHuman] = useState(false);
  const visitor = useVisitor();
  const { pings, measuredAt } = useLatency();
  const [ref, width] = useWidth<HTMLDivElement>();

  // Geometry follows the measured column. Below 480px the labels shrink a
  // point and the axis moves right to give them room.
  const W = Math.round(width);
  const compact = W > 0 && W <= COMPACT_MAX;
  const step = compact ? 70 : 76;
  const top = 30;
  const bottom = top + 9 * step;
  const H = bottom + 30;
  const lineH = compact ? 14 : 15;
  const geom = { top, bottom, lo: top - 12, hi: bottom + 12, lineH, gap: 3 };
  const xAxis = compact ? W - 112 : Math.round(W * 0.6);
  const xLabel = xAxis - 16;
  const xValue = xAxis + 16;

  const stockholm = REGIONS[0];
  const fibre = visitor && visitor.known ? fibreBetween(visitor.pos, stockholm.pos) : null;
  const showFibre = fibre !== null && fibre.km >= SAME_PLACE_KM;

  const measured = REGIONS.map((r) => ({ region: r, ping: pings[r.id] }));
  const okOnes = measured.filter((m) => m.ping.status === 'ok' && m.ping.ms !== null);
  const blocked = measured.filter((m) => m.ping.status === 'blocked');
  const settling = measured.some((m) => m.ping.status === 'idle' || m.ping.status === 'measuring');

  const items: Drawn[] = [
    ...RUNGS.map((r) => ({ id: r.id, ns: r.ns, lines: r.sub ? 2 : 1, label: r.label, sub: r.sub, live: false })),
    ...okOnes.map((m) => ({
      id: `you-${m.region.id}`,
      ns: (m.ping.ms as number) * 1e6,
      lines: 2,
      label: `You to ${m.region.city}`,
      sub: 'measured',
      live: true,
    })),
    ...(showFibre && fibre
      ? [{ id: 'fibre', ns: fibre.ns, lines: 2, label: 'Light in fibre', sub: 'straight to Stockholm', live: true }]
      : []),
  ];
  const rows = layoutLadder(items, geom);
  const byId = new Map(items.map((it) => [it.id, it]));
  // Rank by time, so the human scale swap runs down the ladder in order.
  const rank = new Map(
    [...rows].sort((a, b) => a.ns - b.ns).map((r, i) => [r.id, i] as const),
  );

  const memory = rung('memory');
  const dc = rung('dc');
  const atlantic = rung('atlantic');
  const fibreReach = fmtKm((FIBRE_KM_PER_S * atlantic.ns) / 1e9);

  const valueClass = (on: boolean) => `${styles.value} ${styles.swap} ${on ? styles.swapOn : styles.swapOff}`;
  const decadeClass = (on: boolean) => `${styles.decade} ${styles.swap} ${on ? styles.swapOn : styles.swapOff}`;

  return (
    <div className={styles.explainer}>
      <figure className={`${shared.figure} ${styles.ladderFigure}`}>
        <div className={styles.ladderHead}>
          <button
            type="button"
            role="switch"
            aria-checked={human}
            className={styles.switch}
            onClick={() => setHuman((h) => !h)}
            data-testid="human-switch"
          >
            <span className={styles.track} aria-hidden>
              <span className={styles.knob} />
            </span>
            <span className={styles.switchText}>
              <span>Human scale</span>
              <span className={styles.switchHint}>an L1 cache hit takes one second</span>
            </span>
          </button>
        </div>

        <div ref={ref} className={styles.ladder}>
          {W > 0 ? (
            <svg
              className={`${styles.svg} ${compact ? styles.compact : ''}`}
              width={W}
              height={H}
              viewBox={`0 0 ${W} ${H}`}
              role="img"
              aria-label={`The latency ladder: ${RUNGS.length} published latencies from one nanosecond to 150 milliseconds on a log scale, ${
                okOnes.length ? `with your own round trips to ${okOnes.map((m) => m.region.city).join(', ')} drawn on it` : 'with your own round trips added once measured'
              }.`}
              data-testid="ladder"
              data-human={human ? 'on' : 'off'}
            >
              {decades(geom).map((d) => (
                <g key={d.ns}>
                  <line x1={0} x2={W} y1={d.y} y2={d.y} className={d.labelled ? `${styles.grid} ${styles.gridMajor}` : styles.grid} />
                  {d.labelled ? (
                    <>
                      <text x={0} y={d.y - 5} className={decadeClass(!human)} aria-hidden={human} data-part="decade" data-shown={!human}>
                        {fmtNs(d.ns)}
                      </text>
                      <text x={0} y={d.y - 5} className={decadeClass(human)} aria-hidden={!human} data-part="decade" data-shown={human}>
                        {fmtHuman(d.ns)}
                      </text>
                    </>
                  ) : null}
                </g>
              ))}

              <line x1={xAxis} x2={xAxis} y1={top - 10} y2={bottom + 10} className={styles.axis} />

              {rows.map((row) => {
                const it = byId.get(row.id)!;
                const displaced = Math.abs(row.yRow - row.yTrue) > 1.5;
                const twoLine = it.lines === 2;
                const labelY = twoLine ? row.yRow - lineH / 2 + 4.5 : row.yRow + 4.5;
                const subY = row.yRow + lineH / 2 + 4;
                const style = { '--i': rank.get(row.id) ?? 0 } as CSSProperties;
                return (
                  <g
                    key={row.id}
                    className={it.live ? `${styles.row} ${styles.live}` : styles.row}
                    style={style}
                    data-rung={row.id}
                    data-live={it.live ? 'true' : undefined}
                  >
                    {displaced ? (
                      <>
                        <line x1={xAxis - 5} y1={row.yTrue} x2={xAxis - 12} y2={row.yRow} className={styles.leader} />
                        <line x1={xAxis + 5} y1={row.yTrue} x2={xAxis + 12} y2={row.yRow} className={styles.leader} />
                      </>
                    ) : (
                      <line x1={xAxis - 12} y1={row.yTrue} x2={xAxis + 12} y2={row.yTrue} className={styles.leader} />
                    )}
                    <circle cx={xAxis} cy={row.yTrue} r={3} className={styles.dot} />
                    <text x={xLabel} y={labelY} textAnchor="end" className={styles.label} data-part="label">
                      {it.label}
                    </text>
                    {it.sub ? (
                      <text x={xLabel} y={subY} textAnchor="end" className={styles.sub} data-part="sub">
                        {it.sub}
                      </text>
                    ) : null}
                    <text x={xValue} y={labelY} className={valueClass(!human)} aria-hidden={human} data-part="value" data-shown={!human}>
                      {fmtNs(row.ns)}
                    </text>
                    <text x={xValue} y={labelY} className={valueClass(human)} aria-hidden={!human} data-part="value" data-shown={human}>
                      {fmtHuman(row.ns)}
                    </text>
                  </g>
                );
              })}
            </svg>
          ) : (
            <div className={styles.placeholder} style={{ height: H }} aria-hidden />
          )}
        </div>

        <p className={styles.readout} aria-live="polite" data-testid="readout">
          {human ? (
            <>
              If an L1 cache hit took <b>one second</b>, a main memory reference would take <b>{fmtHuman(memory.ns)}</b>, a round
              trip inside the datacenter <b>{fmtHuman(dc.ns)}</b>, and a packet to the Netherlands and back{' '}
              <b>{fmtHuman(atlantic.ns)}</b>.
              {okOnes.length ? (
                <>
                  {' '}
                  Your own round trip to {okOnes[0].region.city} would take <b>{fmtHuman((okOnes[0].ping.ms as number) * 1e6)}</b>.
                </>
              ) : null}
            </>
          ) : (
            <>
              Each rung up is ten times longer than the one below it. In the <b>{fmtNs(1)}</b> at the top, light travels about 30 cm;
              in the <b>{fmtNs(atlantic.ns)}</b> at the bottom, light in fibre covers about {fibreReach}.
            </>
          )}
        </p>

        <figcaption className={shared.figureCaption}>
          Published figures in ink, your own round trips in the signal colour. Where two rungs would overlap, their labels are
          nudged apart and a short line points back to the true position.
        </figcaption>
      </figure>

      <div className={styles.liveBlock}>
        <h2 className={styles.liveTitle}>Your own rungs</h2>
        <ul className={styles.liveList} aria-live="polite" data-testid="live-list">
          {measured.map(({ region, ping }) => {
            if (ping.status === 'blocked') return null;
            const ok = ping.status === 'ok' && ping.ms !== null;
            return (
              <li key={region.id} className={styles.liveRow} data-region={region.id} data-status={ping.status}>
                <span className={styles.liveName}>You to {region.city}, measured</span>
                {ok ? (
                  <span className={styles.liveVal}>{human ? fmtHuman((ping.ms as number) * 1e6) : `${ping.ms} ms`}</span>
                ) : (
                  <span className={styles.liveValQuiet}>measuring</span>
                )}
                <span className={styles.liveMeta}>
                  {region.id}
                  {ok && human ? `, ${ping.ms} ms in real time` : ''}
                </span>
              </li>
            );
          })}
          {showFibre && fibre && visitor ? (
            <li className={styles.liveRow} data-region="fibre">
              <span className={styles.liveName}>Light in fibre, straight to Stockholm</span>
              <span className={styles.liveVal}>{human ? fmtHuman(fibre.ns) : fmtNs(fibre.ns)}</span>
              <span className={styles.liveMeta}>
                about {fmtKm(fibre.km)} from {visitor.label}, going by your clock&apos;s time zone, at {FIBRE_KM_PER_S.toLocaleString('en-GB')}{' '}
                km/s with no routers on the way
              </span>
            </li>
          ) : null}
        </ul>

        {blocked.length > 0 ? (
          <p className={styles.quiet} data-testid="blocked-note">
            {blocked.length === measured.length
              ? 'This browser could not measure its round trips, so the ladder shows the published rungs only. A content blocker or a strict privacy mode usually does this.'
              : `This browser could not measure the round trip to ${blocked.map((m) => m.region.city).join(' or ')}.`}
          </p>
        ) : null}

        <div className={styles.quietRow}>
          <p className={styles.quiet} style={{ margin: 0 }}>
            {measuredAt
              ? `Smallest of three requests to each region's public health endpoint after a warm-up, measured at ${clock(measuredAt)}.`
              : settling
                ? 'Measuring from this browser: three requests to each region after a warm-up.'
                : ''}
          </p>
          <button type="button" className={play.btn} onClick={() => measureAgain()} disabled={settling}>
            Measure again
          </button>
        </div>
      </div>
    </div>
  );
}
