'use client';

import { useId, useState } from 'react';
import shared from '@/components/Learn/learn.module.css';
import play from '@/components/Play/play.module.css';
import { useWidth } from '@/components/Play/hooks';
import {
  NINES,
  DEFAULT_NINE,
  WINDOWS,
  DAY,
  YEAR,
  MONTH_30,
  downtimeSeconds,
  fmtDuration,
  fmtInt,
  fmtPct,
  budget,
  burnShare,
  type Link,
  PRESETS,
  linkAvailability,
  chainAvailability,
  downtimeShares,
  weakLinks,
  verdict,
} from './logic';
import styles from './explainer.module.css';

// Snap the dial to one of the standard targets and read the downtime off it.
export function Dial() {
  const [idx, setIdx] = useState(DEFAULT_NINE);
  const id = useId();
  const nine = NINES[idx];
  return (
    <div className={shared.figure}>
      <div className={styles.dialTop}>
        <p className={styles.big}>
          <span className={shared.valueLive}>{nine.pct}</span>
          <span className={styles.pctSign}>%</span>
        </p>
        <p className={styles.words} aria-live="polite">
          {nine.words}
        </p>
      </div>
      <label htmlFor={`${id}-dial`} className={play.srOnly}>
        Availability target
      </label>
      <input
        id={`${id}-dial`}
        className={styles.range}
        type="range"
        min={0}
        max={NINES.length - 1}
        step={1}
        value={idx}
        onChange={(e) => setIdx(Number(e.target.value))}
        aria-valuetext={`${nine.pct}%, ${nine.words}`}
      />
      <ul className={styles.ticks} aria-hidden>
        {NINES.map((n, i) => (
          <li key={n.pct} data-on={i === idx}>
            {n.pct}
          </li>
        ))}
      </ul>
      <ul className={styles.readout} aria-live="polite" aria-atomic>
        {WINDOWS.map((w) => (
          <li key={w.key}>
            <span className={styles.cellLabel}>{w.label}</span>
            <span className={styles.cellValue}>{fmtDuration(downtimeSeconds(nine.pct, w.seconds))}</span>
          </li>
        ))}
      </ul>
      <p className={styles.line}>{nine.line}</p>
      <p className={shared.figureCaption}>
        Allowed downtime at {nine.pct}% over each window. A year is 365.25 days, a month here is 30.
      </p>
    </div>
  );
}

const SLO_OPTIONS = NINES.filter((n) => n.pct >= 99 && n.pct <= 99.99);
const WINDOW_OPTIONS = [7, 28, 30, 90];

function num(v: string, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

// The budget, as a number you can spend.
export function Budget() {
  const id = useId();
  const [slo, setSlo] = useState(99.9);
  const [days, setDays] = useState(30);
  const [perDay, setPerDay] = useState('1000000');
  const [minutes, setMinutes] = useState('10');
  const [failing, setFailing] = useState('100');
  const rpd = num(perDay, 0);
  const mins = num(minutes, 0);
  const share = Math.min(100, num(failing, 100)) / 100;
  const b = budget(slo, days * DAY, rpd);
  const burn = burnShare(mins, share, b.seconds);
  const left = b.seconds - mins * 60 * share;
  const burnPct = Math.round(burn * 100);
  return (
    <div className={shared.figure}>
      <div className={styles.fields}>
        <div className={styles.field}>
          <label className={styles.fieldLabel} htmlFor={`${id}-slo`}>
            Objective
          </label>
          <select id={`${id}-slo`} className={styles.select} value={slo} onChange={(e) => setSlo(Number(e.target.value))}>
            {SLO_OPTIONS.map((n) => (
              <option key={n.pct} value={n.pct}>
                {n.pct}%
              </option>
            ))}
          </select>
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel} htmlFor={`${id}-win`}>
            Window
          </label>
          <select id={`${id}-win`} className={styles.select} value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {WINDOW_OPTIONS.map((d) => (
              <option key={d} value={d}>
                {d} days
              </option>
            ))}
          </select>
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel} htmlFor={`${id}-rpd`}>
            Requests per day
          </label>
          <input
            id={`${id}-rpd`}
            className={styles.input}
            type="number"
            inputMode="numeric"
            min={0}
            step={1000}
            value={perDay}
            onChange={(e) => setPerDay(e.target.value)}
          />
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel} htmlFor={`${id}-min`}>
            One incident, minutes
          </label>
          <input
            id={`${id}-min`}
            className={styles.input}
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
          />
        </div>
        <div className={styles.field}>
          <label className={styles.fieldLabel} htmlFor={`${id}-fail`}>
            Requests failing during it, %
          </label>
          <input
            id={`${id}-fail`}
            className={styles.input}
            type="number"
            inputMode="numeric"
            min={0}
            max={100}
            step={1}
            value={failing}
            onChange={(e) => setFailing(e.target.value)}
          />
        </div>
      </div>
      <ul className={styles.out} aria-live="polite" aria-atomic>
        <li>
          <span className={styles.outLabel}>Requests in the window</span>
          <span className={styles.outValue}>{fmtInt(rpd * days)}</span>
        </li>
        <li>
          <span className={styles.outLabel}>Budget</span>
          <span>
            <span className={styles.outValue}>{fmtInt(b.requests)}</span> failed requests, or{' '}
            <span className={styles.outValue}>{fmtDuration(b.seconds)}</span> of total outage
          </span>
        </li>
        <li>
          <span className={styles.outLabel}>This incident costs</span>
          <span>
            <span className={styles.outValue}>{fmtDuration(mins * 60 * share)}</span> of it, which is{' '}
            <span className={`${styles.outValue} ${shared.valueLive}`}>{burnPct}%</span> of the budget
          </span>
        </li>
      </ul>
      <div className={styles.track} role="img" aria-label={`${burnPct}% of the error budget burned by this incident`}>
        <div
          className={`${styles.fill} ${burn > 1 ? styles.fillOver : ''}`}
          style={{ transform: `scaleX(${Math.min(1, Math.max(0, burn))})` }}
        />
      </div>
      <p className={styles.burnLine}>
        {burn > 1 ? (
          <>
            Spent, {burn >= 10 ? Math.round(burn) : burn.toFixed(1)} times over. Under the policy, feature work stops until the window
            rolls on.
          </>
        ) : burn === 1 ? (
          <>Exactly spent. One more failed request and the policy kicks in.</>
        ) : (
          <>
            <span className={styles.outValue}>{fmtDuration(Math.max(0, left))}</span> left for everything else in the next {days} days:
            deploys, migrations, the incident you have not had yet.
          </>
        )}
      </p>
      <p className={shared.figureCaption}>
        Assumes traffic is even through the day, so minutes and requests are the same budget in two units. A spike at the worst
        time costs more requests than the clock suggests.
      </p>
    </div>
  );
}

const COPY_OPTIONS = [1, 2, 3, 4];

function copiesWord(n: number): string {
  return n === 1 ? '1 copy' : `${n} copies`;
}

// The chain of dependencies, each with its own target and copies.
export function Chain() {
  const id = useId();
  const [promised, setPromised] = useState(PRESETS[0].promised);
  const [links, setLinks] = useState<Link[]>(PRESETS[0].links);
  const [nextId, setNextId] = useState(100);
  const [ref, width] = useWidth<HTMLDivElement>();

  const avail = chainAvailability(links);
  const shares = downtimeShares(links);
  const weak = weakLinks(links);
  const perYear = (1 - avail) * YEAR;
  const perMonth = (1 - avail) * MONTH_30;

  const update = (i: number, patch: Partial<Link>) =>
    setLinks((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const remove = (i: number) => setLinks((ls) => ls.filter((_, j) => j !== i));
  const add = () => {
    setLinks((ls) => [...ls, { id: nextId, name: `Service ${ls.length + 1}`, pct: 99.9, copies: 1 }]);
    setNextId((n) => n + 1);
  };
  const preset = (key: string) => {
    const p = PRESETS.find((x) => x.key === key);
    if (!p) return;
    setPromised(p.promised);
    setLinks(p.links);
  };

  return (
    <div className={shared.figure}>
      <div className={styles.promise}>
        <label htmlFor={`${id}-promise`}>You promised</label>
        <select
          id={`${id}-promise`}
          className={styles.select}
          value={promised}
          onChange={(e) => setPromised(Number(e.target.value))}
        >
          {NINES.map((n) => (
            <option key={n.pct} value={n.pct}>
              {n.pct}% ({n.words})
            </option>
          ))}
        </select>
      </div>

      <div ref={ref}>
        <Schematic links={links} width={width} weak={weak} />
      </div>

      <ul className={styles.rows}>
        {links.map((l, i) => {
          const eff = linkAvailability(l);
          return (
            <li key={l.id} className={styles.row}>
              <div className={`${styles.field} ${styles.nameField}`}>
                <label className={styles.fieldLabel} htmlFor={`${id}-name-${l.id}`}>
                  Dependency
                </label>
                <input
                  id={`${id}-name-${l.id}`}
                  className={styles.input}
                  style={{ fontFamily: 'inherit' }}
                  type="text"
                  value={l.name}
                  maxLength={24}
                  onChange={(e) => update(i, { name: e.target.value })}
                />
              </div>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor={`${id}-pct-${l.id}`}>
                  Availability
                </label>
                <select
                  id={`${id}-pct-${l.id}`}
                  className={styles.select}
                  value={l.pct}
                  onChange={(e) => update(i, { pct: Number(e.target.value) })}
                >
                  {NINES.map((n) => (
                    <option key={n.pct} value={n.pct}>
                      {n.pct}%
                    </option>
                  ))}
                </select>
              </div>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor={`${id}-cp-${l.id}`}>
                  Copies
                </label>
                <select
                  id={`${id}-cp-${l.id}`}
                  className={styles.select}
                  value={l.copies}
                  onChange={(e) => update(i, { copies: Number(e.target.value) })}
                >
                  {COPY_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {copiesWord(c)}
                    </option>
                  ))}
                </select>
              </div>
              <p className={styles.rowMeta} data-weak={weak.includes(i)}>
                {l.copies > 1 ? (
                  <>
                    {copiesWord(l.copies)} at {l.pct}%, if independent: <span className={styles.outValue}>{fmtPct(eff)}%</span>.{' '}
                  </>
                ) : null}
                <span className={styles.outValue}>{Math.round(shares[i] * 100)}%</span> of the downtime
                {weak.includes(i) ? (weak.length > 1 ? ', a weak link' : ', the weak link') : ''}
              </p>
              <div className={styles.removeField}>
                <button
                  type="button"
                  className={styles.removeBtn}
                  onClick={() => remove(i)}
                  disabled={links.length <= 1}
                  aria-label={`Remove ${l.name || 'this dependency'}`}
                >
                  Remove
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <div className={play.btnRow}>
        <button type="button" className={play.btn} onClick={add} disabled={links.length >= 10}>
          Add a dependency
        </button>
        {PRESETS.map((p) => (
          <button key={p.key} type="button" className={play.btn} onClick={() => preset(p.key)}>
            {p.label}
          </button>
        ))}
      </div>

      <div className={styles.stack} role="img" aria-label="Share of the expected downtime, one segment per dependency">
        {links.map((l, i) => (
          <div key={l.id} className={styles.seg} data-weak={weak.includes(i)} style={{ width: `${shares[i] * 100}%` }} />
        ))}
      </div>
      <p className={styles.stackCaption}>Who eats the downtime, to first order. The signal segments are the weak links.</p>

      <div className={styles.result} aria-live="polite" aria-atomic>
        <div className={styles.resultTop}>
          <span className={styles.resultLabel}>All of it together</span>
          <p className={styles.resultBig}>
            <span className={shared.valueLive}>{fmtPct(avail)}</span>
            <span className={styles.pctSign}>%</span>
          </p>
          <p className={styles.resultSub}>
            about <span className={styles.outValue}>{fmtDuration(perYear)}</span> a year,{' '}
            <span className={styles.outValue}>{fmtDuration(perMonth)}</span> a month
          </p>
        </div>
        <p className={styles.verdict}>{verdict(promised, avail)}</p>
      </div>
      <p className={shared.figureCaption}>
        Series multiply. Copies help only to the extent they fail independently, which is the part the arithmetic cannot check
        for you.
      </p>
    </div>
  );
}

// Boxes in a row, copies stacked behind, the weak link in signal.
function Schematic({ links, width, weak }: { links: Link[]; width: number; weak: number[] }) {
  if (width < 120 || links.length === 0) return null;
  const n = links.length;
  const pad = 6;
  const gap = n > 6 || width < 420 ? 8 : 14;
  const bw = Math.min(104, (width - pad * 2 - gap * (n - 1)) / n);
  const bh = 34;
  const lift = 5;
  const maxCopies = Math.max(...links.map((l) => l.copies));
  const labels = bw >= 58;
  // The value inside each box shrinks with the box; six boxes at phone width get 9.5px.
  const valueSize = bw >= 58 ? 12 : bw >= 38 ? 9.5 : 0;
  const top = pad + (maxCopies - 1) * lift;
  const h = top + bh + (labels ? 26 : 8) + pad;
  const total = n * bw + (n - 1) * gap;
  const x0 = Math.max(pad, (width - total) / 2);
  const midY = top + bh / 2;
  const chars = Math.max(3, Math.floor(bw / 7.2));
  return (
    <svg
      className={styles.schematic}
      viewBox={`0 0 ${width} ${h}`}
      width={width}
      height={h}
      role="img"
      aria-label={`${n} dependencies in series${maxCopies > 1 ? ', some with copies' : ''}`}
    >
      <line x1={0} y1={midY} x2={width} y2={midY} stroke="currentColor" strokeWidth={1} opacity={0.5} />
      {links.map((l, i) => {
        const x = x0 + i * (bw + gap);
        const isWeak = weak.includes(i);
        const stroke = isWeak ? 'var(--signal)' : 'currentColor';
        const name = l.name.length > chars ? l.name.slice(0, Math.max(1, chars - 1)) + '.' : l.name;
        return (
          <g key={l.id}>
            {Array.from({ length: l.copies - 1 }, (_, k) => l.copies - 1 - k).map((k) => (
              <rect
                key={k}
                x={x + k * lift}
                y={top - k * lift}
                width={bw}
                height={bh}
                rx={3}
                fill="var(--paper)"
                stroke={stroke}
                strokeWidth={1}
                opacity={0.6}
              />
            ))}
            <rect x={x} y={top} width={bw} height={bh} rx={3} fill="var(--paper)" stroke={stroke} strokeWidth={isWeak ? 1.5 : 1} />
            {valueSize > 0 ? (
              <text
                x={x + bw / 2}
                y={midY + valueSize / 3}
                textAnchor="middle"
                fontSize={valueSize}
                fontFamily="var(--font-plex-mono), ui-monospace, monospace"
                fill={isWeak ? 'var(--signal)' : 'currentColor'}
              >
                {l.pct}
              </text>
            ) : null}
            {labels ? (
              <text
                x={x + bw / 2}
                y={top + bh + 17}
                textAnchor="middle"
                fontSize={12}
                fontFamily="var(--font-archivo), system-ui, sans-serif"
                fill="currentColor"
                opacity={0.7}
              >
                {name}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
