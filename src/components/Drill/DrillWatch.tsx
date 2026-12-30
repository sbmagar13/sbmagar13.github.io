'use client';

// Listens for the five real actions of the drill, wherever they happen, and
// marks the steps. Mounted once in the root layout; every check is a no-op
// unless a drill is running (completeStep decides). Taking the page down
// and restoring it is the "restored" stamp; the postmortem is a room; Bisect
// marks its board data-won; the dig tool, the terminal's dig and the
// write-up panel dispatch sb:drill themselves.

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { onDiscovery } from '@/lib/discoveries';
import { normalizePath } from '@/lib/visited';
import { completeStep } from '@/lib/drill';

const READ_DELAY = 1500;

export default function DrillWatch() {
  const pathname = usePathname() ?? '/';

  useEffect(
    () =>
      onDiscovery((d) => {
        if (d.id === 'restored') completeStep('page');
      }),
    [],
  );

  useEffect(() => {
    if (normalizePath(pathname) !== '/writing/redis-keys-outage') return;
    const t = window.setTimeout(() => completeStep('read'), READ_DELAY);
    return () => window.clearTimeout(t);
  }, [pathname]);

  useEffect(() => {
    if (!normalizePath(pathname).startsWith('/play/bisect')) return;
    const mo = new MutationObserver((muts) => {
      for (const m of muts) {
        if ((m.target as HTMLElement).hasAttribute('data-won')) {
          completeStep('bisect');
          return;
        }
      }
    });
    mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-won'] });
    return () => mo.disconnect();
  }, [pathname]);

  useEffect(() => {
    const onEvent = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (typeof id === 'string') completeStep(id);
    };
    window.addEventListener('sb:drill', onEvent);
    return () => window.removeEventListener('sb:drill', onEvent);
  }, []);

  return null;
}
