'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

// Lists marked `data-cascade` land one row after another the first time
// they scroll into view: each child gets --i (its index) and the container
// gets data-in just before it reaches the viewport; the stylesheet does the
// rest, and holds nothing back beforehand, so without JavaScript the page
// is simply complete. Lists that mount later (the numbers on the play hub,
// which wait for storage) are picked up as they arrive.
export default function Cascade() {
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
      // Fire a little before the list enters, so no row is on screen before
      // its own entrance starts.
      { rootMargin: '0px 0px 48px 0px' },
    );

    const take = (els: Iterable<HTMLElement>) => {
      for (const el of els) {
        if (el.dataset.in !== undefined || el.dataset.cascadeSeen !== undefined) continue;
        el.dataset.cascadeSeen = '';
        Array.from(el.children).forEach((child, i) => {
          (child as HTMLElement).style.setProperty('--i', String(i));
        });
        io.observe(el);
      }
    };

    take(document.querySelectorAll<HTMLElement>('[data-cascade]'));
    root.dataset.cascadeReady = '';

    const mo = new MutationObserver((records) => {
      const found: HTMLElement[] = [];
      for (const rec of records) {
        rec.addedNodes.forEach((n) => {
          if (!(n instanceof HTMLElement)) return;
          if (n.matches('[data-cascade]')) found.push(n);
          n.querySelectorAll<HTMLElement>('[data-cascade]').forEach((el) => found.push(el));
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
