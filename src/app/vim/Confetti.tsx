'use client';

// A tiny canvas confetti burst, fired whenever `nonce` changes (and is > 0).
// No dependencies; respects prefers-reduced-motion. Colours are the page's
// signal and the buffer's ink, each at a few opacities, read from the
// surrounding frame at fire time so they follow the theme.

import { useEffect, useRef } from 'react';

const FALLBACK_SIGNAL = '#f08bc1';
const FALLBACK_INK = '#e6e8e2';
const ALPHAS = [1, 0.75, 0.5];

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  rotation: number;
  vr: number;
  life: number;
}

function paletteFor(el: Element): string[] {
  const cs = getComputedStyle(el);
  const signal = cs.getPropertyValue('--signal').trim() || FALLBACK_SIGNAL;
  const ink = cs.getPropertyValue('--buf-ink').trim() || FALLBACK_INK;
  return [signal, signal, ink];
}

export default function Confetti({ nonce }: { nonce: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    if (!nonce) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const rect = parent.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    const colors = paletteFor(parent);
    const particles: Particle[] = Array.from({ length: 90 }, () => ({
      x: rect.width / 2 + (Math.random() - 0.5) * rect.width * 0.3,
      y: rect.height * 0.45,
      vx: (Math.random() - 0.5) * 9,
      vy: -4 - Math.random() * 7,
      size: 3 + Math.random() * 4,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: ALPHAS[Math.floor(Math.random() * ALPHAS.length)],
      rotation: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.3,
      life: 1,
    }));

    const started = performance.now();
    const tick = (now: number) => {
      const elapsed = (now - started) / 1000;
      ctx.clearRect(0, 0, rect.width, rect.height);
      let alive = false;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.35; // gravity
        p.vx *= 0.99;
        p.rotation += p.vr;
        p.life = Math.max(0, 1 - elapsed / 1.4);
        if (p.life <= 0 || p.y > rect.height + 20) continue;
        alive = true;
        ctx.save();
        ctx.globalAlpha = p.life * p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        ctx.restore();
      }
      if (alive) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, rect.width, rect.height);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [nonce]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 z-10"
      aria-hidden
    />
  );
}
