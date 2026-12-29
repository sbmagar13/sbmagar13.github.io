'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

// Deep links land where they were aimed. The browser jumps to a hash as
// soon as the HTML is in, but sections above the target can still grow as
// client parts mount, which leaves the target further down than it was.
// So the jump is repeated a few times as the page settles, unless the
// visitor has started scrolling themselves.
export default function Anchor() {
  const pathname = usePathname();
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (!hash) return;
    let moved = false;
    const onIntent = () => {
      moved = true;
    };
    window.addEventListener('wheel', onIntent, { passive: true });
    window.addEventListener('touchmove', onIntent, { passive: true });
    window.addEventListener('keydown', onIntent);
    const go = () => {
      if (moved) return;
      const el = document.getElementById(decodeURIComponent(hash));
      if (!el) return;
      el.scrollIntoView({ block: 'start', behavior: 'auto' });
    };
    const timers = [120, 500, 1200, 2500].map((ms) => window.setTimeout(go, ms));
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener('wheel', onIntent);
      window.removeEventListener('touchmove', onIntent);
      window.removeEventListener('keydown', onIntent);
    };
  }, [pathname]);
  return null;
}
