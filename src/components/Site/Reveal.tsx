'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

// Reveal on scroll for anything marked `data-reveal`. The stylesheet only
// hides such elements once <html data-reveal-ready> is set, so without
// JavaScript (and for crawlers) the page is simply complete. Whatever is
// already in view when it appears is marked in at once, without motion;
// the rest come in as they scroll into the viewport. Elements that mount
// later (sections that wait for storage) are picked up as they arrive.
export default function Reveal() {
  const pathname = usePathname();
  useEffect(() => {
    const root = document.documentElement;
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

    const take = (els: Iterable<HTMLElement>) => {
      const vh = window.innerHeight;
      for (const el of els) {
        if (el.dataset.in !== undefined) continue;
        const r = el.getBoundingClientRect();
        if (r.top < vh && r.bottom > 0) el.dataset.in = 'now';
        else io.observe(el);
      }
    };

    take(document.querySelectorAll<HTMLElement>('[data-reveal]'));
    root.dataset.revealReady = '';

    const mo = new MutationObserver((records) => {
      const found: HTMLElement[] = [];
      for (const rec of records) {
        rec.addedNodes.forEach((n) => {
          if (!(n instanceof HTMLElement)) return;
          if (n.matches('[data-reveal]')) found.push(n);
          n.querySelectorAll<HTMLElement>('[data-reveal]').forEach((el) => found.push(el));
        });
      }
      if (found.length) take(found);
    });
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, [pathname]);
  return null;
}
