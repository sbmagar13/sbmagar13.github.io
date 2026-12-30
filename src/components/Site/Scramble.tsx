'use client';

// A string that resolves: it starts as noise from the same alphabet and
// locks in from the left over about half a second, the way a digest looks
// while it is still being computed. Used for layer digests as they land.
// Reduced motion shows the final text at once.

import { useEffect, useState } from 'react';

const MS = 560;
const HEX = '0123456789abcdef';

export default function Scramble({ text, alphabet = HEX }: { text: string; alphabet?: string }) {
  const [shown, setShown] = useState(text);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(text);
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / MS);
      const locked = Math.floor(p * text.length);
      let out = '';
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (i < locked || ch === ' ' || !alphabet.includes(ch)) out += ch;
        else out += alphabet[Math.floor(Math.random() * alphabet.length)];
      }
      setShown(out);
      if (p < 1) raf = requestAnimationFrame(step);
      else setShown(text);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [text, alphabet]);

  return <span aria-label={text}>{shown}</span>;
}
