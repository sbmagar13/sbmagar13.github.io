'use client';

// The site shows itself. One minute, driven by the same machinery a visitor
// uses: the cursor ring glides to a button and presses it, the search box
// opens and types, pages turn through the transition layer, the map walks.
// Started by the button on the home page, the palette entry (/?tour=1) or
// an sb:tour event; stopped by Escape, the Stop button, or the end. A
// caption bar along the bottom says what is happening.

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from '@/components/Site/Link';
import { useNavigate } from './transitions';

interface Step {
  path: string;
  caption: string;
  // Milliseconds to hold the caption after the action.
  dwell: number;
  act?: (t: Tools) => Promise<void>;
}

interface Tools {
  sleep: (ms: number) => Promise<void>;
  glideTo: (el: Element | null) => Promise<void>;
  press: (el: Element | null) => Promise<void>;
  button: (label: string) => HTMLButtonElement | null;
}

const STEPS: Step[] = [
  {
    path: '/',
    caption: 'This is a working model of the platform I run from Kathmandu. Everything on it can be broken.',
    dwell: 3200,
  },
  {
    path: '/',
    caption: 'Lose a region and the standby goes dark. The round trips are measured from your browser.',
    dwell: 2600,
    act: async (t) => {
      const lose = t.button('Lose Dublin');
      lose?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      await t.sleep(700);
      await t.glideTo(lose);
      await t.press(lose);
    },
  },
  {
    path: '/',
    caption: 'And bring it back.',
    dwell: 2200,
    act: async (t) => {
      const restore = t.button('Restore everything');
      await t.glideTo(restore);
      await t.press(restore);
    },
  },
  {
    path: '/',
    caption: 'Everything on the site is one keypress away. Cmd K, then type.',
    dwell: 2600,
    act: async (t) => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      await t.sleep(500);
      const search = document.querySelector<HTMLButtonElement>('.nav-search');
      await t.glideTo(search);
      await t.press(search);
      await t.sleep(700);
      const input = document.querySelector<HTMLInputElement>('input[role="combobox"]');
      if (!input) return;
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      const word = 'teapot';
      for (let i = 1; i <= word.length; i++) {
        set?.call(input, word.slice(0, i));
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await t.sleep(110);
      }
      await t.sleep(1600);
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    },
  },
  {
    path: '/play',
    caption: 'Ten small games with an on-call flavour. Dailies, streaks, and links to challenge a friend.',
    dwell: 3400,
    act: async (t) => {
      await t.sleep(600);
      await t.glideTo(document.querySelector('[data-cursor="Play"] a'));
    },
  },
  {
    path: '/me',
    caption: 'Every room you visit pulls a layer of me. The picture develops as you go.',
    dwell: 4200,
    act: async (t) => {
      await t.sleep(400);
      await t.glideTo(document.querySelector('canvas'));
    },
  },
  {
    path: '/map',
    caption: 'It is all one building. Walk it with the arrow keys; Enter goes through a door.',
    dwell: 5200,
    act: async (t) => {
      await t.sleep(800);
      const rooms = Array.from(document.querySelectorAll<SVGGElement>('[class*="roomBox"]'));
      const work = rooms.find((g) => g.textContent?.includes('/work')) ?? null;
      await t.glideTo(work);
      work?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    },
  },
  {
    path: '/map',
    caption: 'That is the tour. Go on, break it.',
    dwell: 6000,
  },
];

export default function Tour() {
  const pathname = usePathname() ?? '/';
  const navigate = useNavigate();
  const router = useRouter();
  const [active, setActive] = useState(false);
  const [step, setStep] = useState(0);
  const [caption, setCaption] = useState('');
  const path = useRef(pathname);
  path.current = pathname;
  const run = useRef(0);

  const stop = useCallback(() => {
    run.current += 1;
    setActive(false);
    setCaption('');
  }, []);

  const start = useCallback(async () => {
    const id = run.current + 1;
    run.current = id;
    const alive = () => run.current === id;
    setActive(true);
    const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
    const tools: Tools = {
      sleep,
      glideTo: async (el) => {
        if (!el) return;
        window.dispatchEvent(new CustomEvent('sb:cursor-to', { detail: el }));
        await sleep(650);
      },
      press: async (el) => {
        if (!(el instanceof HTMLElement)) return;
        el.dataset.tourPress = '';
        el.click();
        await sleep(300);
        delete el.dataset.tourPress;
      },
      // The model's buttons carry a hint under the label, so match the start.
      button: (label) =>
        Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
          (b.textContent ?? '').trim().startsWith(label),
        ) ?? null,
    };
    const normal = (p: string) => (p.length > 1 ? p.replace(/\/+$/, '') : p);
    for (let i = 0; i < STEPS.length; i++) {
      if (!alive()) return;
      const s = STEPS[i];
      setStep(i);
      if (normal(path.current) !== s.path) {
        if (navigate) navigate(s.path);
        else router.push(s.path);
        // Wait for the page, up to a few seconds.
        for (let w = 0; w < 50 && normal(path.current) !== s.path; w++) await sleep(100);
        await sleep(500);
        if (!alive()) return;
      }
      setCaption(s.caption);
      if (s.act) await s.act(tools);
      if (!alive()) return;
      await sleep(s.dwell);
    }
    if (alive()) stop();
  }, [navigate, router, stop]);

  // Ways in: the event (the home button), and ?tour=1 (the palette entry).
  useEffect(() => {
    const onStart = () => {
      if (!active) void start();
    };
    window.addEventListener('sb:tour', onStart);
    return () => window.removeEventListener('sb:tour', onStart);
  }, [active, start]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const q = new URLSearchParams(window.location.search);
    if (q.get('tour') !== '1') return;
    q.delete('tour');
    const rest = q.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}`);
    const t = window.setTimeout(() => void start(), 800);
    return () => window.clearTimeout(t);
    // Only on first mount: the query is read once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Escape stops it, anywhere. Only a real keypress: the tour closes the
  // palette with a synthetic Escape of its own, which must not stop it.
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && e.isTrusted) stop();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, stop]);

  if (!active) return null;
  const last = step === STEPS.length - 1;
  return (
    <div className="tour-bar" role="status" aria-live="polite" data-testid="tour-bar">
      <span className="tour-dots" aria-hidden>
        {STEPS.map((_, i) => (
          <span key={i} className="tour-dot" data-on={i <= step ? '' : undefined} />
        ))}
      </span>
      <span className="tour-caption" key={step}>
        {caption}
      </span>
      {last ? (
        <Link href="/" className="tour-stop" onClick={stop}>
          Back to the start
        </Link>
      ) : (
        <button type="button" className="tour-stop" onClick={stop}>
          Stop
        </button>
      )}
    </div>
  );
}
