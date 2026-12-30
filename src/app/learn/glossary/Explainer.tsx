'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import shared from '@/components/Play/play.module.css';
import { TERMS } from './content';
import { countLabel, filterTerms, groupByLetter, letterId, lettersOf, pickRandom, sortTerms } from './logic';
import styles from './explainer.module.css';

// Sorted once at module load; the server render and the client agree.
const ALL = sortTerms(TERMS);
const LETTERS = lettersOf(ALL);
const SLUGS = new Set(ALL.map((t) => t.slug));

// How long a term stays lit after you were sent to it.
const LIT_MS = 2000;

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// The whole glossary: filter box, A to Z index, random word, and the list.
// The list is rendered here from static data, so it is in the HTML on the
// server render and every term is indexable and reachable without JS.
export default function Explainer() {
  const [query, setQuery] = useState('');
  const [lit, setLit] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef(0);

  const shown = useMemo(() => filterTerms(ALL, query), [query]);
  const groups = useMemo(() => groupByLetter(shown), [shown]);
  const present = useMemo(() => new Set(groups.map((g) => g.letter)), [groups]);

  // Light a term for a moment and, if asked, scroll to it.
  const flash = useCallback((slug: string, scroll: boolean) => {
    const el = document.getElementById(slug);
    if (!el) return;
    if (scroll) el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    setLit(slug);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setLit(null), LIT_MS);
  }, []);

  // Deep links: on load, and whenever the hash changes (a term heading
  // clicked, a link followed). The browser scrolls on its own for a hash
  // change; on load we scroll again in case fonts moved the layout.
  useEffect(() => {
    const read = () => {
      try {
        return decodeURIComponent(window.location.hash.slice(1));
      } catch {
        return '';
      }
    };
    const initial = read();
    if (SLUGS.has(initial)) flash(initial, true);
    const onHash = () => {
      const slug = read();
      if (SLUGS.has(slug)) flash(slug, false);
    };
    window.addEventListener('hashchange', onHash);
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.clearTimeout(timer.current);
    };
  }, [flash]);

  // "/" jumps to the filter from anywhere on the page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      e.preventDefault();
      inputRef.current?.focus();
      inputRef.current?.select();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const clear = () => {
    setQuery('');
    inputRef.current?.focus();
  };

  const random = () => {
    const t = pickRandom(shown, Math.random, lit ?? undefined);
    if (!t) return;
    window.history.replaceState(null, '', `#${t.slug}`);
    flash(t.slug, true);
  };

  const label = countLabel(shown.length, ALL.length, query);

  return (
    <div>
      <div className={styles.tools}>
        <div className={styles.row}>
          <input
            ref={inputRef}
            type="search"
            className={styles.search}
            placeholder="Type a word"
            aria-label="Filter the glossary"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                setQuery('');
              }
            }}
          />
          <p className={styles.count} role="status" aria-live="polite">
            {label}
          </p>
          {query ? (
            <button type="button" className={shared.btn} onClick={clear}>
              Clear
            </button>
          ) : null}
          <button type="button" className={shared.btn} onClick={random} disabled={shown.length === 0}>
            Random word
          </button>
        </div>

        <nav aria-label="A to Z">
          <ul className={styles.index} data-cascade="">
            {LETTERS.map((l) =>
              present.has(l) ? (
                <li key={l}>
                  <a href={`#${letterId(l)}`} className={styles.letterLink}>
                    {l}
                  </a>
                </li>
              ) : (
                <li key={l}>
                  <span className={styles.letterOff} aria-hidden>
                    {l}
                  </span>
                </li>
              ),
            )}
          </ul>
        </nav>
      </div>

      {shown.length === 0 ? (
        <p className={styles.empty}>
          No term matches &ldquo;{query.trim()}&rdquo;. Try a shorter word, or clear the box.
        </p>
      ) : null}

      {groups.map((g) => (
        <section key={g.letter} className={styles.group} aria-labelledby={letterId(g.letter)}>
          <h2 id={letterId(g.letter)} className={styles.letter}>
            {g.letter}
          </h2>
          <dl className={styles.dl}>
            {g.terms.map((t) => (
              <div key={t.slug} className={lit === t.slug ? `${styles.entry} ${styles.entryLit}` : styles.entry}>
                <dt id={t.slug} className={styles.dt}>
                  <a href={`#${t.slug}`} className={styles.term}>
                    {t.term}
                  </a>
                  <a href={`#${t.slug}`} className={styles.perma} aria-label={`Link to ${t.term}`}>
                    link
                  </a>
                </dt>
                <dd className={styles.def}>{t.definition}</dd>
                <dd className={styles.note}>{t.note}</dd>
                {t.source ? <dd className={styles.src}>Source: {t.source}</dd> : null}
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
