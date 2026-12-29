'use client';

import { useEffect } from 'react';
import { GAMES } from '@/app/play/games';
import { unlockDiscovery } from '@/lib/discoveries';
import { readStore, writeStore } from './lib';

// Remembers which games you have opened; all six earns a stamp.
export default function Visited({ slug }: { slug: string }) {
  useEffect(() => {
    const seen = new Set(readStore<string[]>('play:visited', []));
    seen.add(slug);
    writeStore('play:visited', [...seen]);
    if (GAMES.every((g) => seen.has(g.slug))) unlockDiscovery('all-six');
  }, [slug]);
  return null;
}
