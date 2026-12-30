'use client';

import { useEffect, useState } from 'react';
import Link from '@/components/Site/Link';
import { SectionTitle } from '@/components/Site/Page';
import { fmtMs, readStore } from '@/components/Play/lib';
import { fmtSize, fmtTile } from './bytes/logic';
import { fmtClock } from './untangle/logic';
import { RUNGS } from './lights/logic';
import { INCIDENTS } from './type/incidents';
import { DAILY_LEVEL } from './untangle/logic';
import styles from './play.module.css';

interface Row {
  href: string;
  title: string;
  value: string;
}

// Keys of the form play:<slug>:<dayIndex>, one per daily played (or started).
function countDailies(): number {
  let n = 0;
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && /^play:[a-z-]+:\d+$/.test(k)) n++;
    }
  } catch {
    // storage blocked: nothing to count
  }
  return n;
}

function readRows(): Row[] {
  const out: Row[] = [];

  const sprint = readStore<number>('play:type:best', 0);
  const incidents = INCIDENTS.map((i) => ({
    title: i.title,
    best: readStore<{ ms: number; wpm: number } | null>(`play:type:incident:${i.slug}`, null),
  })).filter((x): x is { title: string; best: { ms: number; wpm: number } } => x.best !== null);
  if (sprint > 0 || incidents.length > 0) {
    const parts: string[] = [];
    if (sprint > 0) parts.push(`${sprint} wpm in the sprint`);
    if (incidents.length > 0) {
      const fastest = incidents.slice().sort((a, b) => a.best.ms - b.best.ms)[0];
      parts.push(
        `${incidents.length} of ${INCIDENTS.length} incidents run, fastest ${fmtMs(fastest.best.ms)} (${fastest.title.toLowerCase()})`,
      );
    }
    out.push({ href: '/play/type', title: 'Runbook', value: parts.join(', ') });
  }

  const bytes = readStore<{ score: number; tile: number; moves: number } | null>('play:bytes:best', null);
  if (bytes && bytes.score > 0) {
    out.push({ href: '/play/bytes', title: 'Bytes', value: `${fmtTile(bytes.tile)} tile, ${fmtSize(bytes.score)} merged, in free play` });
  }

  const level = readStore<number>('play:untangle:level', 0);
  const dailyBest = readStore<number | null>(`play:untangle:best:${DAILY_LEVEL}`, null);
  if (level > 0 || dailyBest !== null) {
    const parts: string[] = [];
    if (level > 0) parts.push(`level ${level} without hints`);
    if (dailyBest !== null) parts.push(`best ${fmtClock(dailyBest)} on a daily rack`);
    out.push({ href: '/play/untangle', title: 'Untangle', value: parts.join(', ') });
  }

  const shift = readStore<{ ms: number; acked: number } | null>('play:on-call:best', null);
  const career = readStore<{ shifts: number; acked: number } | null>('play:on-call:career', null);
  if (shift) {
    const tail = career && career.shifts > 1 ? `, ${career.shifts} shifts in all` : '';
    out.push({ href: '/play/on-call', title: 'On call', value: `longest shift ${fmtMs(shift.ms)}, ${shift.acked} acknowledged${tail}` });
  }

  const ladder = readStore<number>('play:lights:ladder', 0);
  if (ladder > 0) {
    const rung = RUNGS[Math.min(ladder, RUNGS.length) - 1];
    out.push({
      href: '/play/lights',
      title: 'Rack lights',
      value:
        ladder >= RUNGS.length
          ? `the whole ladder, up to ${rung.n} by ${rung.n}, at par`
          : `ladder rung ${ladder} of ${RUNGS.length} at par, ${rung.n} by ${rung.n}`,
    });
  }

  return out;
}

// What this browser remembers of your play, in one quiet list. Reads after
// mount; the server render has no numbers and no section.
export default function Numbers() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [dailies, setDailies] = useState(0);
  useEffect(() => {
    setRows(readRows());
    setDailies(countDailies());
  }, []);
  if (!rows || (rows.length === 0 && dailies === 0)) return null;
  return (
    <section className={styles.numbers} aria-labelledby="numbers-title">
      <SectionTitle id="numbers-title">Your numbers</SectionTitle>
      <p className={styles.numbersLede}>From this browser only. Nothing was sent anywhere, and the map has a button that forgets it all.</p>
      <dl className={styles.numbersList} data-cascade="">
        {dailies > 0 ? (
          <div className={styles.numbersRow}>
            <dt className={styles.numbersTerm}>Dailies</dt>
            <dd className={styles.numbersValue}>
              {dailies} {dailies === 1 ? 'day' : 'days'} played
            </dd>
          </div>
        ) : null}
        {rows.map((r) => (
          <div key={r.href} className={styles.numbersRow}>
            <dt className={styles.numbersTerm}>
              <Link href={r.href} className={styles.numbersLink}>
                {r.title}
              </Link>
            </dt>
            <dd className={styles.numbersValue}>{r.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
