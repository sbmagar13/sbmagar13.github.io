'use client';

// The sitewide toys, mounted once in the root layout: the console greeting,
// the tab title while you are away, the Konami code, the night owl stamp,
// and the toast that announces a stamp. The 3D site and the terminal keep
// their own keys and their own toasts, so this stays quiet there.

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { unlockDiscovery } from '@/lib/discoveries';
import { recordVisit } from '@/lib/visited';
import { recordLast } from '@/lib/last';
import { installConsole } from './console';
import { pickAwayTitle } from './status';
import Toast from './Toast';
import styles from './fun.module.css';

const KONAMI = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a'];

export default function Fun() {
  const pathname = usePathname() ?? '/';
  const quiet = pathname.startsWith('/3d') || pathname.startsWith('/terminal');

  useEffect(() => {
    installConsole();
  }, []);

  // The map at /map inks the rooms you have been in.
  useEffect(() => {
    recordVisit(pathname);
  }, [pathname]);

  // The home page offers a way back to the last room. What gets stored is
  // the room being left, not the one arriving: on a route change the
  // previous pathname, and when the tab is hidden or unloaded the current
  // one, so the final room of a session is kept too.
  const here = useRef<string | null>(null);
  useEffect(() => {
    if (here.current !== null && here.current !== pathname) recordLast(here.current);
    here.current = pathname;
  }, [pathname]);
  useEffect(() => {
    const leave = () => {
      if (here.current) recordLast(here.current);
    };
    const onVis = () => {
      if (document.hidden) leave();
    };
    window.addEventListener('pagehide', leave);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pagehide', leave);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // Night owl: here between one and five in the morning, by the visitor's clock.
  useEffect(() => {
    const h = new Date().getHours();
    if (h < 1 || h >= 5) return;
    const id = window.setTimeout(() => unlockDiscovery('night-owl'), 4000);
    return () => window.clearTimeout(id);
  }, []);

  // The tab title while you are in another tab.
  useEffect(() => {
    let original: string | null = null;
    const onVis = () => {
      if (document.hidden) {
        original = document.title;
        document.title = pickAwayTitle(Math.random());
      } else if (original !== null) {
        document.title = original;
        original = null;
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      if (original !== null) document.title = original;
    };
  }, []);

  // Konami. Typing in a field never counts.
  useEffect(() => {
    if (quiet) return;
    let buf: string[] = [];
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      buf = [...buf, e.key.toLowerCase()].slice(-KONAMI.length);
      if (buf.length === KONAMI.length && buf.every((k, i) => k === KONAMI[i])) {
        buf = [];
        unlockDiscovery('konami');
        roll();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [quiet]);

  return quiet ? null : <Toast />;
}

// One full turn around the middle of the viewport. Skipped for people who
// asked for less motion; they still get the stamp.
function roll() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const body = document.body;
  if (body.classList.contains(styles.roll)) return;
  body.style.setProperty('--fun-roll-y', `${window.scrollY + window.innerHeight / 2}px`);
  body.classList.add(styles.roll);
  body.addEventListener('animationend', () => body.classList.remove(styles.roll), { once: true });
}
