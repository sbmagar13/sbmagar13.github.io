'use client';

// A number that rolls to its new value instead of jumping: the live metrics
// on the home model, and anything else measured. Tweens over 420 ms with an
// ease-out, keeps the integer precision it is given, and holds still under
// reduced motion. Tabular figures are the caller's job (the metric styles
// set them).

import { useEffect, useRef, useState } from 'react';

const MS = 420;

function easeOut(p: number): number {
  return 1 - Math.pow(1 - p, 3);
}

export default function CountUp({
  value,
  decimals = 0,
  // Start from zero the first time, so a number arriving on screen rolls up.
  fromZero = false,
}: {
  value: number;
  decimals?: number;
  fromZero?: boolean;
}) {
  const [shown, setShown] = useState<number>(fromZero ? 0 : value);
  const from = useRef<number>(fromZero ? 0 : value);
  const raf = useRef(0);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = from.current;
    if (reduced || !Number.isFinite(value) || start === value) {
      from.current = value;
      setShown(value);
      return;
    }
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / MS);
      const v = start + (value - start) * easeOut(p);
      setShown(v);
      if (p < 1) raf.current = requestAnimationFrame(step);
      else from.current = value;
    };
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [value]);

  return <>{shown.toFixed(decimals)}</>;
}
