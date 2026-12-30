'use client';

// Pulls layers of the image as the visitor explores. Mounted once in the
// root layout. The base layer comes a few seconds after the first page;
// rooms pull theirs after a moment on the page, so a visitor passing
// through on the way somewhere else does not collect it by accident; the
// outage stamps pull the incident layer; a won game board pulls the
// pipelines layer (every game marks its board data-won or data-solved).

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { onDiscovery } from '@/lib/discoveries';
import { normalizePath } from '@/lib/visited';
import { ROOM_LAYERS, STAMP_LAYERS, pullLayer } from '@/lib/image';

const BASE_DELAY = 4500;
const ROOM_DELAY = 1800;

export default function Pull() {
  const pathname = usePathname() ?? '/';

  useEffect(() => {
    const t = window.setTimeout(() => pullLayer('base'), BASE_DELAY);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    const id = ROOM_LAYERS[normalizePath(pathname)];
    if (!id) return;
    const t = window.setTimeout(() => pullLayer(id), ROOM_DELAY);
    return () => window.clearTimeout(t);
  }, [pathname]);

  useEffect(
    () =>
      onDiscovery((d) => {
        const id = STAMP_LAYERS[d.id];
        if (id) pullLayer(id);
      }),
    [],
  );

  useEffect(() => {
    const mo = new MutationObserver((muts) => {
      for (const m of muts) {
        const el = m.target as HTMLElement;
        if (el.hasAttribute('data-won') || el.getAttribute('data-solved') === 'true') {
          pullLayer('pipelines');
          return;
        }
      }
    });
    mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-won', 'data-solved'] });
    return () => mo.disconnect();
  }, []);

  return null;
}
