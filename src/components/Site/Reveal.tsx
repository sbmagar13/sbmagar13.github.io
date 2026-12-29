'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

// Reveal on scroll for anything marked `data-reveal`. The stylesheet only
// hides such elements once <html data-reveal-ready> is set, so without
// JavaScript (and for crawlers) the page is simply complete. Whatever is
// already in view when a page mounts is marked in at once, without motion;
// the rest come in as they scroll into the viewport.
export default function Reveal() {
  const pathname = usePathname();
  useEffect(() => {
    const root = document.documentElement;
    const els = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
    const vh = window.innerHeight;
    for (const el of els) {
      if (el.dataset.in) continue;
      const r = el.getBoundingClientRect();
      if (r.top < vh && r.bottom > 0) el.dataset.in = 'now';
    }
    root.dataset.revealReady = '';
    const rest = els.filter((el) => !el.dataset.in);
    if (rest.length === 0) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          if (!en.isIntersecting) continue;
          (en.target as HTMLElement).dataset.in = '';
          io.unobserve(en.target);
        }
      },
      // The root reaches far above the viewport, so anything flicked past in
      // one scroll still counts as seen; only the bottom edge is a threshold.
      { rootMargin: '10000px 0px -8% 0px' },
    );
    rest.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [pathname]);
  return null;
}
