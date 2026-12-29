'use client';

import { useEffect, useState } from 'react';

// The clock, but only after mount, so the server render and the first
// client render agree. Null means "not on the client yet". Optional tick
// keeps relative phrases ("3 min ago") honest while the tab stays open.
export function useNow(tickMs = 0): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    if (!tickMs) return;
    const id = window.setInterval(() => setNow(Date.now()), tickMs);
    return () => window.clearInterval(id);
  }, [tickMs]);
  return now;
}
