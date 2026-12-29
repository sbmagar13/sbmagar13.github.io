'use client';

import { useEffect } from 'react';
import { LEARN } from '@/app/learn/pages';
import { unlockDiscovery } from '@/lib/discoveries';
import { readStore, writeStore } from '@/components/Play/lib';

// Remembers which field guide pages you have opened; all of them is a stamp.
export default function Visited({ slug }: { slug: string }) {
  useEffect(() => {
    const seen = new Set(readStore<string[]>('learn:visited', []));
    seen.add(slug);
    writeStore('learn:visited', [...seen]);
    if (LEARN.every((p) => seen.has(p.slug))) unlockDiscovery('scholar');
  }, [slug]);
  return null;
}
