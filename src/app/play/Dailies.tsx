'use client';

import { useEffect, useState } from 'react';
import Link from '@/components/Site/Link';
import { dayIndex, msUntilMidnight, readStore } from '@/components/Play/lib';
import { GAMES } from './games';
import styles from './play.module.css';

interface Streak {
  last: number;
  count: number;
}

type Mark = 'done' | 'started';

function countdown(ms: number): string {
  const m = Math.ceil(ms / 60_000);
  const h = Math.floor(m / 60);
  const mm = m % 60;
  if (h === 0) return `${mm} min`;
  return `${h} h ${String(mm).padStart(2, '0')} min`;
}

// A daily that saves its progress as it goes (Bytes) writes `done: false`
// until the board is finished; everything else is done the moment it exists.
export function markFor(value: unknown): Mark | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'object' && (value as { done?: unknown }).done === false) return 'started';
  return 'done';
}

// The strip under the hub title: which dailies are done, when the next set
// arrives, and any streaks. All of it from this browser's storage, read
// after mount so the server render has nothing to disagree with.
export default function Dailies() {
  const dailies = GAMES.filter((g) => g.tags.includes('daily'));
  const [marks, setMarks] = useState<Record<string, Mark | null>>({});
  const [left, setLeft] = useState<number | null>(null);
  const [streaks, setStreaks] = useState<{ title: string; count: number }[]>([]);

  useEffect(() => {
    const day = dayIndex();
    const read = () => {
      const next: Record<string, Mark | null> = {};
      const runs: { title: string; count: number }[] = [];
      for (const g of dailies) {
        next[g.slug] = markFor(readStore<unknown>(`play:${g.slug}:${day}`, null));
        const s = readStore<Streak | null>(`play:${g.slug}:streak`, null);
        if (s && s.last === day && s.count > 1) runs.push({ title: g.title, count: s.count });
      }
      setMarks(next);
      setStreaks(runs);
      setLeft(msUntilMidnight());
    };
    read();
    const id = window.setInterval(read, 30_000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const n = Object.values(marks).filter((m) => m === 'done').length;
  const started = Object.values(marks).filter((m) => m === 'started').length;
  const all = n === dailies.length && dailies.length > 0;

  return (
    <div className={styles.dailies} aria-label="Today's dailies">
      <span className={styles.dailiesLabel}>Today</span>
      <ul className={styles.dailiesList}>
        {dailies.map((g) => {
          const m = marks[g.slug] ?? null;
          return (
            <li key={g.slug} className={styles.dailiesItem} data-done={m === 'done' ? '' : undefined}>
              <Link href={`/play/${g.slug}`} className={styles.dailiesLink}>
                {g.title}
              </Link>
              {m === 'done' ? (
                <span className={styles.dailiesDone}>done</span>
              ) : m === 'started' ? (
                <span className={styles.dailiesStarted}>started</span>
              ) : null}
            </li>
          );
        })}
      </ul>
      <span className={styles.dailiesNote}>
        {left === null
          ? ' '
          : all
            ? `All done. New ones at midnight, in ${countdown(left)}.`
            : `${n === 0 ? (started > 0 ? 'One on the go.' : 'None played yet.') : `${n} of ${dailies.length} done.`} New ones at midnight, in ${countdown(left)}.`}
        {streaks.map((s) => ` ${s.title} streak: ${s.count} days.`).join('')}
      </span>
    </div>
  );
}
