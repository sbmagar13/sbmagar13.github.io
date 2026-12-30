'use client';

import { useEffect } from 'react';

// An ink ripple from the point you pressed, on the site's shared buttons
// (any element whose class is one of the play stylesheet's btn classes).
// The button's own stylesheet draws it from --px and --py; this only
// records where the press landed and restarts the animation.
export default function Press() {
  useEffect(() => {
    let flip = false;
    const onDown = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest<HTMLElement>('button');
      // CSS module classes look like play-module__hash__btn.
      if (!el || !/__btn(Primary)?(\s|$)/.test(el.className)) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--px', `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
      el.style.setProperty('--py', `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
      flip = !flip;
      el.dataset.ripple = flip ? 'a' : 'b';
    };
    document.addEventListener('pointerdown', onDown, { passive: true });
    return () => document.removeEventListener('pointerdown', onDown);
  }, []);
  return null;
}
