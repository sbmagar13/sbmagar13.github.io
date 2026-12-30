'use client';

// Magnetic buttons. The site's primary buttons (the play stylesheet's
// btnPrimary, and anything marked data-magnet) lean a few pixels toward a
// fine pointer that comes near, and settle back when it leaves. Inline
// transforms only while the pointer is close, so the buttons' own hover
// and press transforms take over the rest of the time. Nothing on touch,
// nothing under reduced motion.

import { useEffect } from 'react';

const REACH = 56;
const PULL = 6;
const SELECTOR = '[data-magnet], button[class*="__btnPrimary"]';

export default function Magnet() {
  useEffect(() => {
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!fine || reduced) return;

    let raf = 0;
    let px = 0;
    let py = 0;
    let held = new Set<HTMLElement>();
    let candidates: HTMLElement[] = [];
    let scanned = 0;

    const release = (el: HTMLElement) => {
      el.style.transform = '';
      el.style.transition = '';
      held.delete(el);
    };

    const frame = () => {
      raf = 0;
      const now = performance.now();
      // Re-collect every half second: pages mount and unmount buttons.
      if (now - scanned > 500) {
        candidates = Array.from(document.querySelectorAll<HTMLElement>(SELECTOR));
        scanned = now;
        held.forEach((el) => {
          if (!el.isConnected) held.delete(el);
        });
      }
      const next = new Set<HTMLElement>();
      for (const el of candidates) {
        const r = el.getBoundingClientRect();
        if (r.width === 0) continue;
        const dx = px - Math.max(r.left, Math.min(px, r.right));
        const dy = py - Math.max(r.top, Math.min(py, r.bottom));
        const d = Math.hypot(dx, dy);
        if (d > REACH) continue;
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const k = (1 - d / REACH) * PULL;
        const nx = ((px - cx) / (r.width / 2 + REACH)) * k;
        const ny = ((py - cy) / (r.height / 2 + REACH)) * k;
        if (!held.has(el)) el.style.transition = 'transform 0.18s cubic-bezier(0.2, 0.7, 0.2, 1)';
        el.style.transform = `translate(${nx.toFixed(1)}px, ${ny.toFixed(1)}px)`;
        next.add(el);
      }
      held.forEach((el) => {
        if (!next.has(el)) release(el);
      });
      held = next;
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      px = e.clientX;
      py = e.clientY;
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const onLeave = () => {
      held.forEach(release);
      held = new Set();
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
      if (raf) cancelAnimationFrame(raf);
      held.forEach(release);
    };
  }, []);
  return null;
}
