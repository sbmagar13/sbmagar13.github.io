'use client';

import { useEffect } from 'react';

// Marks <html data-scrolled> once the page has moved, so the sticky nav can
// draw its hairline only when there is something sliding under it.
export default function NavScroll() {
  useEffect(() => {
    const root = document.documentElement;
    let raf = 0;
    const read = () => {
      raf = 0;
      if (window.scrollY > 8) root.dataset.scrolled = '';
      else delete root.dataset.scrolled;
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    read();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
      delete root.dataset.scrolled;
    };
  }, []);
  return null;
}
