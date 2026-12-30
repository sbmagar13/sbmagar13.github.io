'use client';

// Page transitions on top of the App Router. A click on a site link starts a
// view transition (where the browser has them and motion is welcome), pushes
// the route inside it, and lets the transition run once the new page has
// rendered. Elements that share a `view-transition-name` across the two
// pages (a card title and the page title it becomes, the current nav link)
// morph on their own; everything else crossfades. Browsers without the API
// just navigate.

import {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';

type Navigate = (href: string) => void;

const Ctx = createContext<Navigate | null>(null);

// The transition never waits longer than this for the new page. Past it the
// page simply finishes loading in the open, as it would without the API.
const WAIT_MS = 900;

function motionWelcome(): boolean {
  try {
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return true;
  }
}

function pathOf(href: string): string {
  const p = href.split(/[?#]/)[0] || '/';
  return p.length > 1 ? p.replace(/\/+$/, '') : p;
}

export function ViewTransitions({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const pending = useRef<(() => void) | null>(null);

  // The route changed, so the new page is in the DOM: release the transition.
  useEffect(() => {
    pending.current?.();
    pending.current = null;
  }, [pathname]);

  // Back and forward. The router's own popstate listener would swap the
  // page before a transition could photograph the old one, so this listener
  // runs first (capture phase), keeps the event from the router, starts the
  // transition, and hands the router a copy of the event from inside the
  // update callback, once the old page is captured. The transition then
  // runs the other way, so history reads as a direction. Hash changes on the
  // same page are left alone, and so is everything when motion is not
  // welcome or the browser has no transitions.
  const current = useRef(pathname ?? '/');
  current.current = pathname ?? '/';
  useEffect(() => {
    let passing = false;
    const onPop = (e: PopStateEvent) => {
      if (passing) return;
      if (typeof document.startViewTransition !== 'function' || !motionWelcome()) return;
      if (pathOf(window.location.pathname) === pathOf(current.current)) return;
      const root = document.documentElement;
      if (root.classList.contains('vt')) return;
      e.stopImmediatePropagation();
      root.classList.add('vt', 'vt-back');
      const vt = document.startViewTransition(
        () =>
          new Promise<void>((resolve) => {
            pending.current = resolve;
            window.setTimeout(resolve, WAIT_MS);
            passing = true;
            try {
              window.dispatchEvent(new PopStateEvent('popstate', { state: e.state }));
            } finally {
              passing = false;
            }
          }),
      );
      vt.finished.finally(() => root.classList.remove('vt', 'vt-back'));
    };
    window.addEventListener('popstate', onPop, { capture: true });
    return () => window.removeEventListener('popstate', onPop, { capture: true });
  }, []);

  const navigate = useCallback<Navigate>(
    (href) => {
      const same = pathOf(href) === pathOf(pathname ?? '/');
      if (same || typeof document.startViewTransition !== 'function' || !motionWelcome()) {
        router.push(href);
        return;
      }
      const root = document.documentElement;
      root.classList.add('vt');
      const vt = document.startViewTransition(
        () =>
          new Promise<void>((resolve) => {
            pending.current = resolve;
            window.setTimeout(resolve, WAIT_MS);
            startTransition(() => router.push(href));
          }),
      );
      vt.finished.finally(() => root.classList.remove('vt'));
    },
    [router, pathname],
  );

  return <Ctx.Provider value={navigate}>{children}</Ctx.Provider>;
}

// The navigate function, or null outside the provider (plain links then).
export function useNavigate(): Navigate | null {
  return useContext(Ctx);
}
