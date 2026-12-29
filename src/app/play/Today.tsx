'use client';

import { useEffect, useState } from 'react';
import { dayIndex, readStore } from '@/components/Play/lib';
import { markFor } from './Dailies';
import styles from './play.module.css';

// A small "done today" mark on the daily cards, read from the same storage
// the game writes. Appears after mount; the server never knows the day.
export default function Today({ slug }: { slug: string }) {
  const [mark, setMark] = useState<'done' | 'started' | null>(null);
  useEffect(() => {
    setMark(markFor(readStore<unknown>(`play:${slug}:${dayIndex()}`, null)));
  }, [slug]);
  if (!mark) return null;
  return <span className={styles.done}>{mark === 'done' ? 'done today' : 'started today'}</span>;
}
