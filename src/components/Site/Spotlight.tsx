'use client';

import { useEffect } from 'react';

// Pointer-aware cards. Any element with `data-spot` gets --mx/--my (where the
// pointer is, as percentages) and --rx/--ry (a small tilt) while hovered; its
// stylesheet decides what to do with them. Fine pointers only, one frame at
// a time, nothing on touch.
export default function Spotlight() {
  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let raf = 0;
    let last: { el: HTMLElement; x: number; y: number } | null = null;
    const TILT = 5;

    const paint = () => {
      raf = 0;
      if (!last) return;
      const { el, x, y } = last;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      const px = Math.min(1, Math.max(0, (x - r.left) / r.width));
      const py = Math.min(1, Math.max(0, (y - r.top) / r.height));
      el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
      el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
      el.style.setProperty('--rx', `${((px - 0.5) * TILT).toFixed(2)}deg`);
      el.style.setProperty('--ry', `${((0.5 - py) * TILT).toFixed(2)}deg`);
    };

    const onMove = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest<HTMLElement>('[data-spot]');
      if (!el) return;
      last = { el, x: e.clientX, y: e.clientY };
      if (!raf) raf = requestAnimationFrame(paint);
    };

    const onOut = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest<HTMLElement>('[data-spot]');
      if (!el) return;
      const to = e.relatedTarget as Node | null;
      if (to && el.contains(to)) return;
      el.style.removeProperty('--rx');
      el.style.removeProperty('--ry');
      if (last?.el === el) last = null;
    };

    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerout', onOut, { passive: true });
    return () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerout', onOut);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  return null;
}
