'use client';

// A marker-pen highlight that draws itself across a sentence the first time
// it scrolls into view (the .hl rule in globals.css). For the one line on a
// page that tells a visitor what to do next.

import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';

export default function Highlight({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  // Milliseconds before the sweep starts, once in view.
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          el.dataset.on = '';
          io.disconnect();
        }
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <mark ref={ref} className={className ? `hl ${className}` : 'hl'} style={{ '--hl-delay': `${delay}ms` } as CSSProperties}>
      {children}
    </mark>
  );
}
