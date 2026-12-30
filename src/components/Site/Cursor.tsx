'use client';

import { useEffect } from 'react';

// A hairline ring that trails the pointer on devices that have one. It
// grows over anything pressable, shrinks while the button is down, and
// gets out of the way over text fields. The native cursor is untouched.
export default function Cursor() {
  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const ring = document.createElement('div');
    ring.className = 'cursor-ring';
    ring.setAttribute('aria-hidden', 'true');
    // A word beside the ring over anything that says what it does
    // (data-cursor="Play" on a game card, and so on).
    const label = document.createElement('span');
    label.className = 'cursor-label';
    ring.appendChild(label);
    document.body.appendChild(ring);

    let x = -100;
    let y = -100;
    let tx = x;
    let ty = y;
    let raf = 0;
    let on = false;

    const step = () => {
      x += (tx - x) * 0.18;
      y += (ty - y) * 0.18;
      ring.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      if (Math.abs(tx - x) > 0.2 || Math.abs(ty - y) > 0.2) raf = requestAnimationFrame(step);
      else raf = 0;
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      tx = e.clientX;
      ty = e.clientY;
      if (!on) {
        on = true;
        x = tx;
        y = ty;
        ring.dataset.on = '';
      }
      const t = e.target as Element | null;
      const text = t?.closest('input:not([type="range"]):not([type="checkbox"]), textarea, [contenteditable]');
      const press = t?.closest('a, button, [role="button"], [role="slider"], [role="tab"], summary, label, input[type="range"]');
      if (text) ring.dataset.text = '';
      else delete ring.dataset.text;
      if (press) ring.dataset.hover = '';
      else delete ring.dataset.hover;
      const named = t?.closest<HTMLElement>('[data-cursor]');
      const word = named?.dataset.cursor ?? '';
      if (word) {
        if (label.textContent !== word) label.textContent = word;
        ring.dataset.label = '';
      } else {
        delete ring.dataset.label;
      }
      if (!raf) raf = requestAnimationFrame(step);
    };
    const onDown = () => {
      ring.dataset.press = '';
    };
    const onUp = () => {
      delete ring.dataset.press;
    };
    const onLeave = (e: MouseEvent) => {
      if (e.relatedTarget === null) {
        on = false;
        delete ring.dataset.on;
      }
    };

    // Something asked the ring to go and sit on an element (the search box
    // when it opens); the next real pointer move takes over again.
    const onSend = (e: Event) => {
      const el = (e as CustomEvent<HTMLElement>).detail;
      if (!el || !document.contains(el)) return;
      const r = el.getBoundingClientRect();
      tx = r.left + Math.min(28, r.width / 2);
      ty = r.top + r.height / 2;
      on = true;
      ring.dataset.on = '';
      ring.dataset.hover = '';
      delete ring.dataset.text;
      if (!raf) raf = requestAnimationFrame(step);
    };
    window.addEventListener('sb:cursor-to', onSend);
    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerdown', onDown, { passive: true });
    document.addEventListener('pointerup', onUp, { passive: true });
    document.addEventListener('mouseout', onLeave, { passive: true });
    return () => {
      window.removeEventListener('sb:cursor-to', onSend);
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('mouseout', onLeave);
      if (raf) cancelAnimationFrame(raf);
      ring.remove();
    };
  }, []);
  return null;
}
