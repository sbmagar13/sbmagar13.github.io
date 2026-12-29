'use client';

import { useEffect, useState } from 'react';
import { dayIndex, readStore } from '@/components/Play/lib';
import styles from './play.module.css';

// A small "done today" mark on the daily cards, read from the same storage
// the game writes. Appears after mount; the server never knows the day.
export default function Today({ slug }: { slug: string }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    setDone(readStore<unknown>(`play:${slug}:${dayIndex()}`, null) !== null);
  }, [slug]);
  if (!done) return null;
  return <span className={styles.done}>done today</span>;
}
