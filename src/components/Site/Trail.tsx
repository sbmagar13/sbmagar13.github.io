'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

// An ink flick behind a fast pointer: a hairline that follows quick moves
// and fades in under a second, like a pen lifted off paper. Slow, careful
// moves leave nothing, so it never gets in the way of reading. Fine
// pointers only, never under reduced motion, and quiet where the page has
// its own canvas (the terminal, the 3D site).

const FADE_MS = 700;
const SPEED = 0.9; // px per ms before a move counts as a flick
const MAX_POINTS = 120;

export default function Trail() {
  const pathname = usePathname() ?? '/';
  const quiet = pathname.startsWith('/3d') || pathname.startsWith('/terminal');

  useEffect(() => {
    if (quiet) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = document.createElement('canvas');
    canvas.className = 'ink-trail';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      canvas.remove();
      return;
    }

    let dpr = 1;
    let w = 0;
    let h = 0;
    const size = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    };
    size();
    window.addEventListener('resize', size);

    const ink = () => getComputedStyle(document.documentElement).getPropertyValue('--ink-2').trim() || '#5a5750';
    let color = ink();
    const mo = new MutationObserver(() => {
      color = ink();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-blackout'] });

    const pts: { x: number; y: number; t: number; gap: boolean }[] = [];
    let raf = 0;
    let last: { x: number; y: number; t: number } | null = null;

    const draw = () => {
      raf = 0;
      const now = performance.now();
      while (pts.length && now - pts[0].t > FADE_MS) pts.shift();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (pts.length < 2) return;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = color;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        if (b.gap) continue;
        const age = (now - b.t) / FADE_MS;
        ctx.globalAlpha = Math.max(0, 0.55 * (1 - age));
        ctx.lineWidth = 1.2 + 0.8 * (1 - age);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(draw);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const now = performance.now();
      const p = { x: e.clientX, y: e.clientY, t: now };
      if (last) {
        const dt = Math.max(1, now - last.t);
        const speed = Math.hypot(p.x - last.x, p.y - last.y) / dt;
        if (speed >= SPEED) {
          // A fresh stroke starts a gap, so a slow pause does not join two flicks.
          const gap = pts.length > 0 && now - pts[pts.length - 1].t > 90;
          pts.push({ ...p, gap });
          if (pts.length > MAX_POINTS) pts.shift();
          if (!raf) raf = requestAnimationFrame(draw);
        }
      }
      last = p;
    };
    document.addEventListener('pointermove', onMove, { passive: true });

    return () => {
      document.removeEventListener('pointermove', onMove);
      window.removeEventListener('resize', size);
      mo.disconnect();
      if (raf) cancelAnimationFrame(raf);
      canvas.remove();
    };
  }, [quiet]);
  return null;
}
