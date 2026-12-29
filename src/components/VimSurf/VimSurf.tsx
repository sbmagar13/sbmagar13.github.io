'use client';

// Sitewide Vim navigation: j/k/d/u scrolling, gg/G jumps, a ':' command line
// and a '?' help overlay. Mounted once in the root layout. Stays out of the
// way of inputs, the /terminal page, and the /vim dojo (they own their keys).

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { unlockDiscovery } from '@/lib/discoveries';

const ROUTES: Record<string, string> = {
  home: '/',
  h: '/',
  work: '/work',
  blog: '/blog',
  play: '/play',
  games: '/play',
  tools: '/tools',
  learn: '/learn',
  guide: '/learn',
  map: '/map',
  cheat: '/cheatsheet',
  cheatsheet: '/cheatsheet',
  sheet: '/cheatsheet',
  vim: '/vim',
  dojo: '/vim',
  terminal: '/terminal',
  term: '/terminal',
  '3d': '/3d',
  colophon: '/colophon',
  resume: '/resume',
  writing: '/writing/redis-keys-outage',
};

const HELP_ROWS: [string, string][] = [
  ['j / k', 'scroll down / up'],
  ['d / u', 'half page down / up'],
  ['gg / G', 'top / bottom of page'],
  ['f', 'link hints: type the label to follow'],
  [':', 'command line: :blog :work :play :learn :tools :map :cheat :vim :terminal :resume :q'],
  ['?', 'toggle this help'],
  ['Esc', 'close'],
];

const EGGS: Record<string, string> = {
  'w!': "E45: 'readonly' option is set. it's my website.",
  '!rm -rf /': 'E77: nice try. this site is read-only.',
  'rm -rf /': 'E77: nice try. this site is read-only.',
  'make coffee': 'brewing… ETA: never (static site) ☕',
  'set mouse=a': "E999: we don't do that here.",
  noh: 'ok. nothing was highlighted anyway.',
  vimtutor: 'good instinct. run it in a real terminal, or try :vim here.',
  sudo: "E77: sudo won't help. it's a static site and you're a guest.",
  ls: 'work  blog  play  tools  vim  terminal  resume  colophon',
  'echo $USER': 'visitor',
  tabnew: 'this site has one tab. it is enough.',
  'help me': 'press ? for the keys. if the help you need is a break, try :play.',
  'set paste': 'go on then. nothing here is editable, but the gesture is noted.',
};

const HINT_ALPHABET = 'asdfghjkl';

interface Hint {
  label: string;
  x: number;
  y: number;
  el: HTMLElement;
}

function buildHintLabels(count: number): string[] {
  const letters = HINT_ALPHABET.split('');
  if (count <= letters.length) return letters.slice(0, count);
  const labels: string[] = [];
  for (const a of letters) {
    for (const b of letters) {
      labels.push(a + b);
      if (labels.length >= count) return labels;
    }
  }
  return labels;
}

function collectHints(): Hint[] {
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>('a[href], button, [role="button"], [role="link"]')
  ).filter((el) => {
    if (el.closest('[aria-hidden="true"]')) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return false;
    if (rect.bottom < 0 || rect.top > window.innerHeight) return false;
    if (rect.right < 0 || rect.left > window.innerWidth) return false;
    const style = window.getComputedStyle(el);
    return style.visibility !== 'hidden' && style.display !== 'none';
  });
  const capped = candidates.slice(0, 81);
  const labels = buildHintLabels(capped.length);
  return capped.map((el, i) => {
    const rect = el.getBoundingClientRect();
    return { label: labels[i], x: Math.max(2, rect.left), y: Math.max(2, rect.top), el };
  });
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return Boolean(target.closest('.xterm'));
}

export default function VimSurf() {
  const pathname = usePathname();
  const router = useRouter();
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmd, setCmd] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [showHintChip, setShowHintChip] = useState(false);
  const [hints, setHints] = useState<Hint[] | null>(null);
  const [typedHint, setTypedHint] = useState('');
  const lastG = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const messageTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const disabled = pathname?.startsWith('/terminal') || pathname?.startsWith('/vim');

  const flash = useCallback((text: string, ms = 2600) => {
    setMessage(text);
    if (messageTimer.current) clearTimeout(messageTimer.current);
    messageTimer.current = setTimeout(() => setMessage(''), ms);
  }, []);

  // first-visit hint chip. Only where there is a keyboard to speak vim
  // with: on touch devices the chip would just cover content.
  useEffect(() => {
    if (disabled) return;
    try {
      const hasKeyboard = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
      if (hasKeyboard && !window.localStorage.getItem('vimsurf-hinted')) {
        setShowHintChip(true);
      }
    } catch {
      // ignore
    }
  }, [disabled]);

  const dismissHint = useCallback(() => {
    setShowHintChip(false);
    try {
      window.localStorage.setItem('vimsurf-hinted', '1');
    } catch {
      // ignore
    }
  }, []);

  // The chip is a hint, not a banner: it leaves on its own after a while so
  // it never sits on top of the page's own content for long.
  useEffect(() => {
    if (!showHintChip) return;
    const t = setTimeout(dismissHint, 10_000);
    return () => clearTimeout(t);
  }, [showHintChip, dismissHint]);

  const runCommand = useCallback(
    (raw: string) => {
      const command = raw.trim().replace(/^:/, '');
      setCmdOpen(false);
      setCmd('');
      if (!command) return;

      if (command === 'q' || command === 'quit') {
        unlockDiscovery('vim-escape');
        if (window.history.length > 1) window.history.back();
        else router.push('/');
        return;
      }
      if (command === 'pwd') {
        flash(window.location.pathname);
        return;
      }
      if (command === 'q!') {
        unlockDiscovery('vim-escape');
        window.location.href =
          'https://www.google.com/search?q=how+do+i+exit+vim';
        return;
      }
      if (command === 'w') {
        flash("E45: 'readonly' option is set (this is my website, not yours)");
        return;
      }
      if (command === 'wq' || command === 'x') {
        unlockDiscovery('vim-escape');
        flash('written. goodbye.');
        setTimeout(() => {
          if (window.history.length > 1) window.history.back();
          else router.push('/');
        }, 700);
        return;
      }
      if (command === 'help' || command === 'h?') {
        setHelpOpen(true);
        return;
      }
      if (EGGS[command]) {
        flash(EGGS[command]);
        return;
      }
      const route = ROUTES[command];
      if (route) {
        dismissHint();
        router.push(route);
        return;
      }
      flash(`E492: Not an editor command: ${command}`);
    },
    [router, flash, dismissHint]
  );

  useEffect(() => {
    if (disabled) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;

      if (helpOpen) {
        if (event.key === 'Escape' || event.key === '?' || event.key === 'q') {
          event.preventDefault();
          setHelpOpen(false);
        }
        return;
      }
      if (cmdOpen) return; // the input handles its own keys

      // link-hint mode: consume letters until a label matches
      if (hints) {
        event.preventDefault();
        if (event.key === 'Escape') {
          setHints(null);
          setTypedHint('');
          return;
        }
        if (/^[a-z]$/.test(event.key)) {
          const typed = typedHint + event.key;
          const matches = hints.filter((h) => h.label.startsWith(typed));
          const exact = matches.find((h) => h.label === typed);
          if (exact) {
            setHints(null);
            setTypedHint('');
            dismissHint();
            exact.el.click();
            return;
          }
          if (matches.length === 0) {
            setHints(null);
            setTypedHint('');
            return;
          }
          setTypedHint(typed);
        }
        return;
      }

      switch (event.key) {
        case 'f': {
          event.preventDefault();
          dismissHint();
          const collected = collectHints();
          if (collected.length) {
            setHints(collected);
            setTypedHint('');
          }
          break;
        }
        case 'j':
          event.preventDefault();
          window.scrollBy({ top: 70, behavior: 'instant' as ScrollBehavior });
          break;
        case 'k':
          event.preventDefault();
          window.scrollBy({ top: -70, behavior: 'instant' as ScrollBehavior });
          break;
        case 'd':
          event.preventDefault();
          window.scrollBy({ top: window.innerHeight / 2, behavior: 'smooth' });
          break;
        case 'u':
          event.preventDefault();
          window.scrollBy({ top: -window.innerHeight / 2, behavior: 'smooth' });
          break;
        case 'g': {
          const now = Date.now();
          if (now - lastG.current < 450) {
            event.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
            lastG.current = 0;
          } else {
            lastG.current = now;
          }
          break;
        }
        case 'G':
          event.preventDefault();
          window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
          break;
        case ':':
          event.preventDefault();
          dismissHint();
          setCmdOpen(true);
          setTimeout(() => inputRef.current?.focus(), 0);
          break;
        case '?':
          event.preventDefault();
          dismissHint();
          setHelpOpen(true);
          break;
        case 'Escape':
          setCmdOpen(false);
          setCmd('');
          break;
      }
    };

    const onScroll = () => {
      if (hints) {
        setHints(null);
        setTypedHint('');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScroll);
    };
  }, [disabled, cmdOpen, helpOpen, dismissHint, hints, typedHint]);

  if (disabled) return null;

  return (
    <>
      {/* Vimium-style link hints */}
      {hints
        ? hints
            .filter((h) => h.label.startsWith(typedHint))
            .map((h) => (
              <span
                key={h.label}
                data-testid="vimsurf-hint"
                className="print:hidden fixed z-[60] rounded border border-yellow-600/80 bg-gradient-to-b from-yellow-100 to-yellow-300 px-1.5 py-0.5 font-mono text-[11px] font-bold text-yellow-950 shadow-lg"
                style={{ left: h.x, top: h.y }}
              >
                <span className="opacity-40">{typedHint}</span>
                {h.label.slice(typedHint.length)}
              </span>
            ))
        : null}

      {/* hint chip for first-time visitors */}
      {showHintChip && !cmdOpen && !helpOpen ? (
        <button
          onClick={() => {
            dismissHint();
            setHelpOpen(true);
          }}
          className="print:hidden fixed bottom-4 right-4 z-50 rounded border border-rule bg-paper px-3 py-2 font-mono text-xs text-ink-2 transition-colors hover:border-ink hover:text-ink"
        >
          psst: this site speaks vim. press <kbd className="text-signal">?</kbd>
        </button>
      ) : null}

      {/* statusline message */}
      {message ? (
        <div className="print:hidden fixed bottom-0 left-0 right-0 z-50 border-t border-rule bg-paper px-4 py-2 font-mono text-xs text-signal">
          {message}
        </div>
      ) : null}

      {/* command line */}
      {cmdOpen ? (
        <div className="print:hidden fixed bottom-0 left-0 right-0 z-50 flex items-center border-t border-rule bg-paper px-4 py-2 font-mono text-sm">
          <span className="text-signal">:</span>
          <input
            ref={inputRef}
            value={cmd}
            onChange={(event) => setCmd(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') runCommand(cmd);
              if (event.key === 'Escape') {
                setCmdOpen(false);
                setCmd('');
              }
            }}
            onBlur={() => {
              setCmdOpen(false);
              setCmd('');
            }}
            className="ml-1 flex-1 bg-transparent text-ink outline-none"
            spellCheck={false}
            autoComplete="off"
            aria-label="Vim command line"
          />
          <span className="text-ink-3">blog, work, play, tools, vim, terminal, q</span>
        </div>
      ) : null}

      {/* help overlay */}
      {helpOpen ? (
        <div
          className="print:hidden fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-6"
          onClick={() => setHelpOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-md border border-rule bg-paper p-6 text-ink"
            onClick={(event) => event.stopPropagation()}
          >
            <p className="text-base font-semibold tracking-tight">This site speaks vim.</p>
            <table className="mt-4 w-full font-mono text-sm">
              <tbody>
                {HELP_ROWS.map(([keys, description]) => (
                  <tr key={keys}>
                    <td className="py-1.5 pr-6 align-top">
                      <kbd className="rounded border border-rule bg-land px-1.5 py-0.5 text-ink">
                        {keys}
                      </kbd>
                    </td>
                    <td className="py-1.5 text-ink-2">{description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-4 text-sm text-ink-3">
              Want to actually learn this? Try the{' '}
              <a href="/vim/" className="text-ink underline underline-offset-[3px] decoration-rule hover:decoration-signal">
                Vim Dojo
              </a>
              .
            </p>
          </div>
        </div>
      ) : null}
    </>
  );
}
