'use client';

// The palette. Cmd K (Ctrl K elsewhere) or the button in the nav opens one
// box that finds anything on this site: pages, games, tools, glossary terms,
// ports, status codes, exit codes, the true things, posts, and a few actions.
// The index is fetched from /search.json the first time it opens and never
// before, so no page pays for it. Quiet on /3d and /terminal, which have
// their own keys.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { usePathname, useRouter } from 'next/navigation';
import { useNavigate } from '@/components/Site/transitions';
import { unlockDiscovery } from '@/lib/discoveries';
import { askSite } from '@/lib/ask';
import { clearOverride, getTheme, hasOverride, setTheme } from '@/components/Site/theme';
import { GROUP_LABEL, type Item } from './index';
import { matchRanges, prepare, search, tokenize, type Prepared } from './search';
import styles from './palette.module.css';

export const OPEN_EVENT = 'sb:palette';
const RECENT_KEY = 'site:palette-recent';
const RECENT_MAX = 5;

let cache: Item[] | null = null;
let loading: Promise<Item[]> | null = null;

function loadIndex(): Promise<Item[]> {
  if (cache) return Promise.resolve(cache);
  if (!loading) {
    loading = fetch('/search.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j: { items: Item[] }) => {
        cache = j.items;
        return cache;
      })
      .finally(() => {
        loading = null;
      });
  }
  return loading;
}

function readRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function pushRecent(id: string): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...readRecent().filter((x) => x !== id)].slice(0, RECENT_MAX)));
  } catch {
    /* fine */
  }
}

// Rows the palette adds itself: things to do rather than places to go.
type Action = Item & { run: () => string | void };

function pick<T>(list: T[]): T | undefined {
  return list.length ? list[Math.floor(Math.random() * list.length)] : undefined;
}

const SUGGESTED = ['home', 'map', 'cheatsheet', 'stamps', 'play', 'learn'];

// The whole site as a container, the same line /run shows.
const DOCKER_CMD = 'docker run --rm -p 8080:8080 ghcr.io/sbmagar13/sagarbudhathoki.com';

// A question gets an answer pinned above the results: the query ends with
// "?" or starts with "ask ", and is at least this long. askSite() runs here
// in the browser over the career record, so the row is there before the
// index has loaded and even if it never does. The row carries the first
// line of the answer and opens the whole thing on /ask.
const ANSWER_ID = 'ask-answer';
const ANSWER_MIN = 8;
const ANSWER_TITLE = 90;

function questionOf(query: string): string | null {
  const q = query.trim();
  if (q.length < ANSWER_MIN) return null;
  const prefixed = /^ask\s/i.test(q);
  if (!prefixed && !q.endsWith('?')) return null;
  const question = (prefixed ? q.replace(/^ask\s+/i, '') : q).trim();
  return /[a-z0-9]/i.test(question) ? question : null;
}

function answerRow(question: string): Item {
  const { answer } = askSite(question);
  return {
    id: ANSWER_ID,
    title: answer.slice(0, ANSWER_TITLE).trimEnd(),
    hint: 'Open the full answer on /ask',
    group: 'action',
    href: `/ask/?q=${encodeURIComponent(question)}`,
  };
}

// The panel fades for this long before it unmounts (palette.module.css).
const CLOSE_MS = 120;

export default function Palette() {
  const pathname = usePathname() ?? '/';
  const router = useRouter();
  const navigate = useNavigate();
  // Page transitions where the browser has them; a plain push otherwise.
  const visit = useCallback((href: string) => (navigate ? navigate(href) : router.push(href)), [navigate, router]);
  const quiet = pathname.startsWith('/3d') || pathname.startsWith('/terminal');

  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<number | null>(null);
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<Item[] | null>(cache);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(0);
  const [status, setStatus] = useState('');
  const [recent, setRecent] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const hint = useHint(open, query);
  const listRef = useRef<HTMLUListElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);

  // The box morphs out of the nav's search button and back into it through
  // the View Transitions API where the browser has it and motion is welcome;
  // elsewhere the box fades the old way. `data-palette` on <html> hands the
  // shared name from the button to the box for the duration.
  const morph = useCallback((change: () => void, opening: boolean): boolean => {
    const root = document.documentElement;
    let reduced = false;
    try {
      reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      // treat as not reduced
    }
    if (typeof document.startViewTransition !== 'function' || reduced || root.classList.contains('vt')) return false;
    root.classList.add('vt', 'palette-vt');
    const vt = document.startViewTransition(() => {
      if (opening) root.dataset.palette = 'open';
      else delete root.dataset.palette;
      flushSync(change);
    });
    vt.finished.finally(() => root.classList.remove('vt', 'palette-vt'));
    return true;
  }, []);

  // Closing is two steps: mark the box as leaving so it can fade, then take
  // it down and hand focus back to wherever it came from.
  const finishClose = useCallback(() => {
    closeTimer.current = null;
    setClosing(false);
    setOpen(false);
    setQuery('');
    setStatus('');
    delete document.documentElement.dataset.palette;
    const el = returnTo.current;
    returnTo.current = null;
    if (el && document.contains(el)) el.focus();
  }, []);

  const close = useCallback(() => {
    if (closeTimer.current !== null) return;
    if (morph(finishClose, false)) return;
    setClosing(true);
    closeTimer.current = window.setTimeout(finishClose, CLOSE_MS);
  }, [finishClose, morph]);

  const show = useCallback(() => {
    if (closeTimer.current !== null) {
      // Asked back mid-fade: stay.
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
      setClosing(false);
    } else {
      returnTo.current = document.activeElement as HTMLElement | null;
    }
    setRecent(readRecent());
    if (!morph(() => setOpen(true), true)) setOpen(true);
    unlockDiscovery('palette');
    if (!cache) {
      loadIndex()
        .then((list) => setItems(list))
        .catch(() => setFailed(true));
    }
  }, [morph]);

  useEffect(
    () => () => {
      if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    },
    [],
  );

  // Cmd K / Ctrl K toggles; the nav button asks through a window event.
  useEffect(() => {
    if (quiet) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (open) close();
        else show();
      }
    };
    const onOpen = () => show();
    window.addEventListener('keydown', onKey);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, [quiet, open, close, show]);

  // Focus the box, lock the page, and let a route change close it.
  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    // The cursor ring glides over to the box, so the eye follows the hand.
    if (inputRef.current) window.dispatchEvent(new CustomEvent('sb:cursor-to', { detail: inputRef.current }));
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    setClosing(false);
    setOpen(false);
    delete document.documentElement.dataset.palette;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const prepared = useMemo<Prepared[]>(() => (items ? prepare(items) : []), [items]);

  const actions = useMemo<Action[]>(() => {
    if (!items) return [];
    const theme = getTheme();
    const list: Action[] = [
      {
        id: 'act-theme',
        title: theme === 'day' ? 'Switch to night' : 'Switch to day',
        hint: 'The sun decides by default. This overrides it, until you say otherwise.',
        group: 'action',
        href: '#',
        keys: 'theme dark light mode night day toggle',
        run: () => setTheme(theme === 'day' ? 'night' : 'day', true),
      },
      {
        id: 'act-random-game',
        title: 'Pick a game for me',
        hint: 'One of the nine, at random.',
        group: 'action',
        href: '#',
        keys: 'random play surprise bored',
        run: () => {
          const g = pick(items.filter((i) => i.group === 'play'));
          if (g) visit(g.href);
        },
      },
      {
        id: 'act-random-fact',
        title: 'Tell me a true thing',
        hint: 'A random one from the bank, with its source.',
        group: 'action',
        href: '#',
        keys: 'random fact trivia',
        run: () => {
          const f = pick(items.filter((i) => i.group === 'fact'));
          if (f) window.location.assign(f.href);
        },
      },
      {
        id: 'act-copy',
        title: 'Copy the link to this page',
        hint: 'To the clipboard. Nothing else happens.',
        group: 'action',
        href: '#',
        keys: 'copy url link share clipboard',
        run: () => {
          navigator.clipboard?.writeText(window.location.href).catch(() => undefined);
          return 'Copied.';
        },
      },
      {
        id: 'act-runbook',
        title: 'Run the runbook checks',
        hint: 'DNS, the edge, the last deploy, the probe, GitHub, from this browser, in order.',
        group: 'action',
        href: '#',
        keys: 'runbook checks diagnose down outage dns edge deploy probe github',
        // The runbook reads its query on mount, so it takes the long way
        // round, as a true thing does.
        run: () => window.location.assign('/runbook/?run=1'),
      },
      {
        id: 'act-docker',
        title: 'Copy the docker command',
        hint: `${DOCKER_CMD}, to the clipboard.`,
        group: 'action',
        href: '#',
        keys: 'docker container image run ghcr pull copy clipboard ship',
        run: () => {
          try {
            navigator.clipboard.writeText(DOCKER_CMD).catch(() => undefined);
          } catch {
            // No clipboard here; the hint still shows the command.
          }
          unlockDiscovery('run');
          return 'Copied.';
        },
      },
    ];
    if (hasOverride()) {
      list.push({
        id: 'act-sun',
        title: 'Follow the sun again',
        hint: 'Drop your theme choice and let the daylight where you are decide.',
        group: 'action',
        href: '#',
        keys: 'theme auto sun reset',
        run: () => clearOverride(),
      });
    }
    return list;
    // getTheme() is read when the palette opens; the theme rarely changes underneath it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, open, router, visit]);

  const preparedActions = useMemo(() => prepare(actions), [actions]);

  const tokens = useMemo(() => tokenize(query), [query]);
  const question = useMemo(() => questionOf(query), [query]);

  // What the list shows: results for a query, or recents and suggestions.
  // A question puts its answer first, index or no index.
  const rows = useMemo<{ section?: string; item: Item }[]>(() => {
    const pinned: { section?: string; item: Item }[] = question ? [{ item: answerRow(question) }] : [];
    if (!items) return pinned;
    if (tokens.length) {
      const hits = search([...prepared, ...preparedActions], query, 12);
      return [...pinned, ...hits.map((h) => ({ item: h.item }))];
    }
    const byId = new Map<string, Item>();
    for (const i of items) byId.set(i.id, i);
    for (const a of actions) byId.set(a.id, a);
    const out: { section?: string; item: Item }[] = [];
    const rec = recent.map((id) => byId.get(id)).filter((x): x is Item => Boolean(x));
    rec.forEach((item, i) => out.push({ section: i === 0 ? 'Recent' : undefined, item }));
    const sugg = SUGGESTED.map((id) => byId.get(id))
      .filter((x): x is Item => Boolean(x))
      .filter((x) => !rec.includes(x))
      .slice(0, 6);
    sugg.forEach((item, i) => out.push({ section: i === 0 ? 'Somewhere to start' : undefined, item }));
    actions.slice(0, 3).forEach((item, i) => out.push({ section: i === 0 ? 'Or' : undefined, item }));
    return out;
  }, [items, tokens, prepared, preparedActions, query, recent, actions, question]);

  useEffect(() => {
    setActive(0);
  }, [query, open]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const go = useCallback(
    (item: Item) => {
      // The answer row is never a recent: its text changes with the question.
      if (item.id !== ANSWER_ID) pushRecent(item.id);
      const act = actions.find((a) => a.id === item.id);
      if (act) {
        const msg = act.run();
        if (msg) {
          setStatus(msg);
          setRecent(readRecent());
          return;
        }
        close();
        return;
      }
      close();
      // Anything with a query string or outside the app shell takes the long
      // way round so the destination mounts fresh and reads its parameters.
      if (item.href.includes('?') || item.href.endsWith('.xml')) {
        window.location.assign(item.href);
        return;
      }
      const [path, hash] = item.href.split('#');
      const here = pathname.replace(/\/$/, '') === path.replace(/\/$/, '');
      if (here && hash) {
        window.location.hash = hash;
        return;
      }
      visit(item.href);
    },
    [actions, close, pathname, visit],
  );

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowDown' || (e.ctrlKey && e.key === 'n')) {
      e.preventDefault();
      setActive((a) => (rows.length ? (a + 1) % rows.length : 0));
    } else if (e.key === 'ArrowUp' || (e.ctrlKey && e.key === 'p')) {
      e.preventDefault();
      setActive((a) => (rows.length ? (a - 1 + rows.length) % rows.length : 0));
    } else if (e.key === 'Home') {
      setActive(0);
    } else if (e.key === 'End') {
      setActive(Math.max(rows.length - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const r = rows[active];
      if (r) go(r.item);
    }
  };

  if (!open || quiet) return null;

  const activeId = rows[active] ? `palette-opt-${rows[active].item.id}` : undefined;

  return (
    <div
      className={styles.scrim}
      data-closing={closing ? '' : undefined}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        className={styles.panel}
        // Inline, because the CSS module would hash the name and the nav
        // button's copy of it would no longer match.
        style={{ viewTransitionName: 'palette' }}
        data-closing={closing ? '' : undefined}
        role="dialog"
        aria-modal="true"
        aria-label="Search this site"
        onKeyDown={(e) => {
          // Keep Tab inside the box: the input and the close button are the
          // only two stops, and the page behind is hidden by the scrim.
          if (e.key !== 'Tab') return;
          const stops = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('input, button'));
          if (stops.length < 2) return;
          const first = stops[0];
          const last = stops[stops.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }}
      >
        <div className={styles.head}>
          <span className={styles.prompt} aria-hidden>
            &gt;
          </span>
          <input
            ref={inputRef}
            className={styles.input}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={activeId}
            aria-autocomplete="list"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="go"
            placeholder={hint}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
          />
          <button type="button" className={styles.esc} onClick={close} aria-label="Close">
            esc
          </button>
        </div>

        {rows.length > 0 ? (
          <ul id="palette-list" ref={listRef} className={styles.list} role="listbox" aria-label="Results">
            {rows.map((r, i) => (
              <Row
                key={r.item.id}
                index={i}
                section={r.section}
                item={r.item}
                label={r.item.id === ANSWER_ID ? 'answer' : undefined}
                tokens={tokens}
                selected={i === active}
                onHover={() => setActive(i)}
                onPick={() => go(r.item)}
              />
            ))}
          </ul>
        ) : failed ? (
          <p className={styles.empty}>The index did not load. The nav still works, and so does guessing the address.</p>
        ) : !items ? (
          <p className={styles.empty}>Loading the index. It is one small file, fetched once.</p>
        ) : (
          <p className={styles.empty}>
            Nothing for &ldquo;{query.trim()}&rdquo;. The site is small. Try fewer letters, a number, a path like /play, or
            a question ending in ?.
          </p>
        )}

        <div className={styles.foot}>
          {status ? (
            <span className={styles.footStatus} role="status">
              {status}
            </span>
          ) : (
            <span>Try teapot, 137, 6379, thundering herd, a path, or a question ending in ?.</span>
          )}
          <span className={styles.footKeys}>
            <kbd>↑</kbd> <kbd>↓</kbd> move, <kbd>enter</kbd> go, <kbd>esc</kbd> leave
          </span>
        </div>
      </div>
    </div>
  );
}

function Row({
  index,
  section,
  item,
  label,
  tokens,
  selected,
  onHover,
  onPick,
}: {
  index: number;
  section?: string;
  item: Item;
  // Overrides the group label on the right (the answer row says "answer").
  label?: string;
  tokens: string[];
  selected: boolean;
  onHover: () => void;
  onPick: () => void;
}) {
  return (
    <>
      {section ? (
        <li className={styles.section} role="presentation">
          {section}
        </li>
      ) : null}
      <li
        id={`palette-opt-${item.id}`}
        data-index={index}
        className={styles.row}
        role="option"
        aria-selected={selected}
        data-answer={label === 'answer' ? '' : undefined}
        style={{ '--i': Math.min(index, 9) } as React.CSSProperties}
        onMouseMove={onHover}
        onMouseDown={(e) => e.preventDefault()}
        onClick={onPick}
      >
        <span className={styles.title}>
          <Highlight text={item.title} tokens={tokens} />
        </span>
        <span className={styles.group}>{label ?? GROUP_LABEL[item.group]}</span>
        {item.hint ? <span className={styles.hint}>{item.hint}</span> : null}
      </li>
    </>
  );
}

function Highlight({ text, tokens }: { text: string; tokens: string[] }) {
  const ranges = tokens.length ? matchRanges(text, tokens) : [];
  if (!ranges.length) return <>{text}</>;
  const parts: React.ReactNode[] = [];
  let last = 0;
  ranges.forEach(([a, b], i) => {
    if (a > last) parts.push(text.slice(last, a));
    parts.push(<mark key={i}>{text.slice(a, b)}</mark>);
    last = b;
  });
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

// The empty search box types its own suggestions, one after another, the
// way someone might: a few examples of what the index knows. Still text
// under reduced motion, and the plain placeholder once the visitor types.
const HINTS = ['A page, a game, a term, a port number', 'Try teapot', 'Try 137', 'Try thundering herd', 'Try /play/bisect', 'Try 6379', 'Or ask: hardest incident?'];
function useHint(open: boolean, query: string): string {
  const [hint, setHint] = useState(HINTS[0]);
  useEffect(() => {
    if (!open || query) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setHint(HINTS[0]);
      return;
    }
    let alive = true;
    let timer = 0;
    let which = 0;
    const type = (text: string, i: number, after: () => void) => {
      if (!alive) return;
      setHint(text.slice(0, i));
      if (i < text.length) timer = window.setTimeout(() => type(text, i + 1, after), 38);
      else timer = window.setTimeout(after, 1500);
    };
    const erase = (text: string, i: number, after: () => void) => {
      if (!alive) return;
      setHint(text.slice(0, i));
      if (i > 0) timer = window.setTimeout(() => erase(text, i - 1, after), 18);
      else timer = window.setTimeout(after, 240);
    };
    const next = () => {
      which = (which + 1) % HINTS.length;
      type(HINTS[which], 0, () => erase(HINTS[which], HINTS[which].length, next));
    };
    // The first line is already there; hold it, then start typing the rest.
    timer = window.setTimeout(() => erase(HINTS[0], HINTS[0].length, next), 2200);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      setHint(HINTS[0]);
    };
  }, [open, query]);
  return hint;
}
