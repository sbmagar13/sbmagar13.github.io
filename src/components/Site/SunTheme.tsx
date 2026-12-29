'use client';

import { useEffect } from 'react';
import { sunAltitude } from '@/components/Atlas/geo';
import { getVisitor } from './visitor';
import { applyAutoTheme } from './theme';

// Mounted once in the root layout: every page follows the sun at the
// visitor's rough position unless they have picked a theme by hand. The
// inline boot script in <head> already made a first guess from the local
// hour, so this only ever corrects it, and re-checks as time passes.
export default function SunTheme() {
  useEffect(() => {
    const tick = () => {
      const v = getVisitor();
      if (v) applyAutoTheme(sunAltitude(v.pos, new Date()));
    };
    tick();
    const id = setInterval(tick, 5 * 60_000);
    return () => clearInterval(id);
  }, []);
  return null;
}
