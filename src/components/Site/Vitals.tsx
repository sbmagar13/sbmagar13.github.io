'use client';

import { useEffect } from 'react';

// Field performance, counted not logged. Each Core Web Vital is sent to
// GoatCounter once per page view as an event named by metric and rating
// (vitals/LCP/good), which is a count and nothing else: no value, no URL,
// no visitor. Skipped when the counter is not loaded or the page is local.
type Counter = { count: (o: { path: string; title?: string; event: boolean }) => void };

export default function Vitals() {
  useEffect(() => {
    if (process.env.NODE_ENV === 'development') return;
    let done = false;
    const send = (name: string, rating: string) => {
      const gc = (window as unknown as { goatcounter?: Counter }).goatcounter;
      if (!gc || typeof gc.count !== 'function') return;
      try {
        gc.count({ path: `vitals/${name}/${rating}`, title: `${name} ${rating}`, event: true });
      } catch {
        // the counter is a nicety
      }
    };
    import('web-vitals')
      .then(({ onLCP, onCLS, onINP }) => {
        if (done) return;
        const report = (m: { name: string; rating: string }) => send(m.name, m.rating);
        onLCP(report);
        onCLS(report);
        onINP(report);
      })
      .catch(() => {
        // nothing to measure with
      });
    return () => {
      done = true;
    };
  }, []);
  return null;
}
