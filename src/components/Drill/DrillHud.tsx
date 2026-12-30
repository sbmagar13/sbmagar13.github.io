'use client';

// While a drill runs, the clock follows you: a small pill in the corner on
// every page but the drill's own, with the time and the steps done, that
// takes you back to the drill. Gone the moment the drill finishes or is
// abandoned.

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from '@/components/Site/Link';
import { STEP_COUNT, elapsedMs, fmtClock, isRunning, onDrillChange, readDrill, type DrillState } from '@/lib/drill';

export default function DrillHud() {
  const pathname = usePathname() ?? '/';
  const [state, setState] = useState<DrillState | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    setState(readDrill());
    return onDrillChange(() => setState(readDrill()));
  }, []);

  const running = state !== null && isRunning(state);
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [running]);

  if (!running || !state || pathname.startsWith('/drill') || pathname.startsWith('/terminal') || pathname.startsWith('/3d')) {
    return null;
  }
  const done = Object.keys(state.done).length;
  return (
    <Link href="/drill" className="drill-hud" aria-label={`The drill, ${fmtClock(elapsedMs(state, now))} on the clock, ${done} of ${STEP_COUNT} steps done`}>
      <span className="drill-hud-dot" aria-hidden />
      <span className="drill-hud-time">{fmtClock(elapsedMs(state, now))}</span>
      <span className="drill-hud-steps">
        {done}/{STEP_COUNT}
      </span>
    </Link>
  );
}
