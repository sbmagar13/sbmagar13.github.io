'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { dayIndex, msUntilMidnight, readStore } from '@/components/Play/lib';
import { GAMES } from './games';
import styles from './play.module.css';

interface Streak {
  last: number;
  count: number;
}

function countdown(ms: number): string {
  const m = Math.ceil(ms / 60_000);
  const h = Math.floor(m / 60);
  const mm = m % 60;
  if (h === 0) return `${mm} min`;
  return `${h} h ${String(mm).padStart(2, '0')} min`;
}

// The strip under the hub title: which dailies are done, when the next set
// arrives, and the Ping streak. All of it from this browser's storage, read
// after mount so the server render has nothing to disagree with.
export default function Dailies() {
  const dailies = GAMES.filter((g) => g.tags.includes('daily'));
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [left, setLeft] = useState<number | null>(null);
  const [streak, setStreak] = useState<Streak | null>(null);

  useEffect(() => {
    const day = dayIndex();
    const read = () => {
      const next: Record<string, boolean> = {};
      for (const g of dailies) next[g.slug] = readStore<unknown>(`play:${g.slug}:${day}`, null) !== null;
      setDone(next);
      const s = readStore<Streak | null>('play:ping:streak', null);
      setStreak(s && s.last === day ? s : null);
      setLeft(msUntilMidnight());
    };
    read();
    const id = window.setInterval(read, 30_000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const n = Object.values(done).filter(Boolean).length;
  const all = n === dailies.length && dailies.length > 0;

  return (
    <div className={styles.dailies} aria-label="Today's dailies">
      <span className={styles.dailiesLabel}>Today</span>
      <ul className={styles.dailiesList}>
        {dailies.map((g) => (
          <li key={g.slug} className={styles.dailiesItem} data-done={done[g.slug] ? '' : undefined}>
            <Link href={`/play/${g.slug}`} className={styles.dailiesLink}>
              {g.title}
            </Link>
            {done[g.slug] ? <span className={styles.dailiesDone}>done</span> : null}
          </li>
        ))}
      </ul>
      <span className={styles.dailiesNote}>
        {left === null
          ? ' '
          : all
            ? `All done. New ones at midnight, in ${countdown(left)}.`
            : `${n === 0 ? 'None played yet.' : `${n} of ${dailies.length} done.`} New ones at midnight, in ${countdown(left)}.`}
        {streak && streak.count > 1 ? ` Ping streak: ${streak.count} days.` : ''}
      </span>
    </div>
  );
}
