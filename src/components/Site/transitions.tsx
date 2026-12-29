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
