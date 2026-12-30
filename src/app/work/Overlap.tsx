'use client';

// The overlap: four local days on one axis, the visitor's clock. Each row
// is a city's day with its 9 to 6 as a band; a column is the same instant
// in every row. Every offset is read from Intl.DateTimeFormat at the
// current instant, so daylight saving is whatever the browser's zone data
// says it is. No offset is written down in this file.
//
// The server renders the three fixed rows with empty tracks; the bands,
// hour labels, the visitor's row and the sentence only exist after mount,
// inside a strip whose height is fixed in CSS, so nothing below shifts.

import { useEffect, useState, type CSSProperties } from 'react';
import styles from './overlap.module.css';

const DAY = 24 * 60;
const OFFICE_START = 9 * 60;
const OFFICE_END = 18 * 60;
const HOUR_LABELS = [0, 6, 12, 18];

interface Zone {
  id: string;
  tz: string;
  city: string;
  label: string;
}

// eu-north-1 is Stockholm, eu-west-1 is Dublin; the home page names them
// the same way. Kathmandu is where I am.
const FIXED: Zone[] = [
  { id: 'ktm', tz: 'Asia/Kathmandu', city: 'Kathmandu', label: 'Kathmandu, where I am' },
  { id: 'sto', tz: 'Europe/Stockholm', city: 'Stockholm', label: 'Stockholm, where production runs' },
  { id: 'dub', tz: 'Europe/Dublin', city: 'Dublin', label: 'Dublin, the standby' },
];

interface Row {
  id: string;
  city: string;
  label: string;
  // Minutes east of UTC right now, and minutes ahead of the visitor.
  offset: number;
  delta: number;
  self: boolean;
}

interface Model {
  rows: Row[];
  nowFrac: number;
  sentence: string;
}

const NEUTRAL_LABEL =
  'Office hours in Kathmandu, Stockholm and Dublin against your local time, on one axis.';

// The zone's offset from UTC at this instant, in minutes: format the same
// instant as a wall clock in that zone, read the wall clock back as if it
// were UTC, and take the difference. h23 so midnight reads 00, never 24.
function offsetMinutes(tz: string, at: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at);
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value ?? NaN);
  const wall = Date.UTC(
    read('year'),
    read('month') - 1,
    read('day'),
    read('hour'),
    read('minute'),
    read('second'),
  );
  const instant = at.getTime() - at.getMilliseconds();
  return Math.round((wall - instant) / 60_000);
}

// Both sides of a zone comparison go through the engine's own
// canonicaliser, so an alias (Asia/Katmandu) still matches.
function canonical(tz: string): string | null {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: tz }).resolvedOptions().timeZone ?? null;
  } catch {
    return null;
  }
}

function visitorZone(): string | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz && canonical(tz) ? tz : null;
  } catch {
    return null;
  }
}

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

// Minutes the visitor's 9 to 6 shares with a zone that is `delta` minutes
// ahead. Both windows are nine hours on a 24 hour circle, so at most one
// of the three day shifts can touch.
function overlapMinutes(delta: number): number {
  let total = 0;
  for (const shift of [-DAY, 0, DAY]) {
    const start = OFFICE_START - delta + shift;
    const end = OFFICE_END - delta + shift;
    total += Math.max(0, Math.min(OFFICE_END, end) - Math.max(OFFICE_START, start));
  }
  return total;
}

function fmtDuration(min: number): string {
  return `${Math.floor(min / 60)} h ${min % 60} min`;
}

function fmtOffset(min: number): string {
  const sign = min < 0 ? '-' : '+';
  const abs = Math.abs(min);
  const h = String(Math.floor(abs / 60)).padStart(2, '0');
  const m = String(abs % 60).padStart(2, '0');
  return `UTC${sign}${h}:${m}`;
}

function compute(now: Date): Model {
  const visitorTz = visitorZone();
  const visitorCanon = visitorTz ? canonical(visitorTz) : null;
  // Without a readable zone the axis still follows the visitor's clock,
  // through the Date offset; only the named row is dropped.
  const visitorOffset = visitorTz ? offsetMinutes(visitorTz, now) : -now.getTimezoneOffset();

  const rows: Row[] = FIXED.map((z) => {
    const offset = offsetMinutes(z.tz, now);
    const self = visitorCanon !== null && canonical(z.tz) === visitorCanon;
    return {
      id: z.id,
      city: z.city,
      label: self ? `You, also in ${z.city}` : z.label,
      offset,
      delta: offset - visitorOffset,
      self,
    };
  });
  if (visitorTz && !rows.some((r) => r.self)) {
    rows.push({ id: 'you', city: 'You', label: 'You', offset: visitorOffset, delta: 0, self: true });
  }

  const utcMin = now.getUTCHours() * 60 + now.getUTCMinutes();
  const nowFrac = mod(utcMin + visitorOffset, DAY) / DAY;

  const compared = rows
    .filter((r) => (r.id === 'ktm' || r.id === 'sto') && !r.self)
    .map((r) => `${r.city}'s by ${fmtDuration(overlapMinutes(r.delta))}`);
  const sentence = `Your 9 to 6 overlaps ${compared.join(' and ')}.`;

  return { rows, nowFrac, sentence };
}

// The 9 to 6 band on the visitor's axis, in day fractions; two pieces
// when it crosses the visitor's midnight.
function bands(delta: number): Array<{ start: number; end: number; cutStart: boolean; cutEnd: boolean }> {
  const start = mod(OFFICE_START - delta, DAY);
  const end = start + (OFFICE_END - OFFICE_START);
  if (end <= DAY) {
    return [{ start: start / DAY, end: end / DAY, cutStart: false, cutEnd: false }];
  }
  return [
    { start: start / DAY, end: 1, cutStart: false, cutEnd: true },
    { start: 0, end: (end - DAY) / DAY, cutStart: true, cutEnd: false },
  ];
}

function hourMarks(delta: number): Array<{ hour: number; frac: number; edge: 'start' | 'end' | null }> {
  return HOUR_LABELS.map((hour) => {
    const minute = mod(hour * 60 - delta, DAY);
    const frac = minute / DAY;
    const edge = minute < 45 ? 'start' : minute > DAY - 45 ? 'end' : null;
    return { hour, frac, edge };
  });
}

export default function Overlap() {
  const [model, setModel] = useState<Model | null>(null);

  useEffect(() => {
    let timer = 0;
    const tick = () => setModel(compute(new Date()));
    // Land on the minute, then once a minute.
    const schedule = () => {
      const wait = 60_000 - (Date.now() % 60_000) + 50;
      timer = window.setTimeout(() => {
        tick();
        schedule();
      }, wait);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    tick();
    schedule();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const rows: Array<Row | Zone> = model ? model.rows : FIXED;
  const stripStyle = { '--now': model ? model.nowFrac : 0 } as CSSProperties;

  return (
    <div className={styles.wrap}>
      <div
        className={model ? `${styles.strip} ${styles.ready}` : styles.strip}
        role="img"
        aria-label={model ? model.sentence : NEUTRAL_LABEL}
        style={stripStyle}
      >
        {rows.map((row) => {
          const live = 'delta' in row ? row : null;
          return (
            <div key={row.id} className={styles.row} data-testid="overlap-row">
              <div className={styles.label}>
                <span className={styles.city}>{row.label}</span>
                {live ? <span className={styles.offset}>{fmtOffset(live.offset)}</span> : null}
              </div>
              <div className={styles.cell}>
                <div className={styles.track}>
                  {live
                    ? bands(live.delta).map((b) => (
                        <span
                          key={b.start}
                          className={styles.band}
                          data-cut-start={b.cutStart ? '' : undefined}
                          data-cut-end={b.cutEnd ? '' : undefined}
                          style={{ left: `${b.start * 100}%`, width: `${(b.end - b.start) * 100}%` }}
                        />
                      ))
                    : null}
                  {live
                    ? hourMarks(live.delta).map((m) => (
                        <span key={m.hour} className={styles.tick} style={{ left: `${m.frac * 100}%` }} />
                      ))
                    : null}
                </div>
                <div className={styles.hours} aria-hidden="true">
                  {live
                    ? hourMarks(live.delta).map((m) => (
                        <span
                          key={m.hour}
                          className={styles.hour}
                          data-edge={m.edge ?? undefined}
                          style={{ left: `${m.frac * 100}%` }}
                        >
                          {String(m.hour).padStart(2, '0')}
                        </span>
                      ))
                    : null}
                </div>
                {live ? <div className={styles.now} /> : null}
              </div>
            </div>
          );
        })}
      </div>

      <p className={styles.sentence} data-testid="overlap-sentence">
        {model ? model.sentence : 'Reading your clock to work out the overlap.'}
      </p>
      <p className={styles.note}>
        The bands are office hours, 9 to 6, as a convention; nobody is claiming those are anyone&apos;s
        actual hours. The line is now, on your clock. Offsets come from your browser&apos;s time zone
        data at this moment, so daylight saving is already in.
      </p>
    </div>
  );
}
