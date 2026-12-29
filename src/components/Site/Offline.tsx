'use client';

import { useEffect } from 'react';

// Registers the service worker at /sw.js once the page has loaded, so the
// games, the tools and the field guide keep working without a network.
// Skipped in development so the dev server is never cached, and anywhere
// that is not https or localhost, where the browser would refuse anyway.
export default function Offline() {
  useEffect(() => {
    if (process.env.NODE_ENV === 'development') return;
    if (!('serviceWorker' in navigator)) return;
    const { protocol, hostname } = window.location;
    const local = hostname === 'localhost' || hostname === '127.0.0.1';
    if (protocol !== 'https:' && !local) return;

    const register = () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // A failed registration leaves the site exactly as it was.
      });
    };
    if (document.readyState === 'complete') {
      register();
      return;
    }
    window.addEventListener('load', register, { once: true });
    return () => window.removeEventListener('load', register);
  }, []);
  return null;
}
