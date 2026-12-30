'use client';

// The page behind /ask: one question in, one answer out, with the page it
// came from. askSite() is a pattern match over src/data/career.ts, no model
// and no network, so the answer is the same for everyone and a link to it
// can be shared. The question rides in ?q= so the palette, the terminal and
// a copied link all land on the same answer.

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from '@/components/Site/Link';
import { IDENTITY } from '@/data/career';
import { SAMPLE_QUESTIONS, askSite, type AskResult, type AskSource } from '@/lib/ask';
import { unlockDiscovery } from '@/lib/discoveries';
import styles from './ask.module.css';

// Longer than any question worth asking; keeps the URL and the subject line sane.
const MAX_LENGTH = 200;
const HISTORY_MAX = 5;
const COPIED_MS = 2000;

interface Asked {
  question: string;
  result: AskResult;
  // Bumps on every ask so the answer block re-enters even for the same text.
  n: number;
}

function isExternal(href: string): boolean {
  return /^https?:\/\//.test(href);
}

// Static files sit outside the app shell, so a page transition cannot reach
// them; they take a plain anchor like everywhere else on the site.
function isFile(href: string): boolean {
  return /\.(pdf|xml|json|txt)$/.test(href);
}

function Source({ source }: { source: AskSource }) {
  if (isExternal(source.href)) {
    return (
      <a className={styles.source} href={source.href} target="_blank" rel="noopener noreferrer">
        {source.label}
      </a>
    );
  }
  if (isFile(source.href)) {
    return (
      <a className={styles.source} href={source.href}>
        {source.label}
      </a>
    );
  }
  return (
    <Link className={styles.source} href={source.href}>
      {source.label}
    </Link>
  );
}

export default function Ask() {
  const [text, setText] = useState('');
  const [asked, setAsked] = useState<Asked | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const count = useRef(0);
  const copyTimer = useRef<number | null>(null);

  const ask = useCallback((raw: string, syncUrl = true) => {
    const question = raw.trim().slice(0, MAX_LENGTH);
    if (!question) return;
    const result = askSite(question);
    count.current += 1;
    setText(question);
    setAsked({ question, result, n: count.current });
    setHistory((h) => [question, ...h.filter((q) => q !== question)].slice(0, HISTORY_MAX));
    if (result.matched) unlockDiscovery('ask');
    if (syncUrl) {
      try {
        window.history.replaceState(null, '', `${window.location.pathname}?q=${encodeURIComponent(question)}`);
      } catch {
        // a sandboxed frame; the answer still shows
      }
    }
  }, []);

  // ?q= from the palette, the terminal, or a shared link. Read after mount
  // because this is a static export: the server render has no query string.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('q');
    if (q && q.trim()) ask(q, false);
  }, [ask]);

  useEffect(
    () => () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    ask(text);
  };

  const copyLink = () => {
    if (!navigator.clipboard?.writeText) return;
    navigator.clipboard
      .writeText(window.location.href)
      .then(() => {
        setCopied(true);
        if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
        copyTimer.current = window.setTimeout(() => {
          copyTimer.current = null;
          setCopied(false);
        }, COPIED_MS);
      })
      .catch(() => undefined);
  };

  const earlier = history.filter((q) => q !== asked?.question);
  const mailto = asked ? `mailto:${IDENTITY.email}?subject=${encodeURIComponent(asked.question)}` : '';

  return (
    <div className={styles.ask}>
      <form className={styles.form} onSubmit={onSubmit}>
        <label htmlFor="ask-input" className={styles.label}>
          Your question
        </label>
        <div className={styles.row}>
          <input
            id="ask-input"
            data-testid="ask-input"
            className={styles.input}
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={SAMPLE_QUESTIONS[0]}
            maxLength={MAX_LENGTH}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="sentences"
            spellCheck={false}
            enterKeyHint="go"
          />
          <button type="submit" className={styles.submit} data-magnet="">
            Ask
          </button>
        </div>
      </form>

      <ul className={styles.chips} aria-label="Sample questions">
        {SAMPLE_QUESTIONS.map((q) => (
          <li key={q}>
            <button
              type="button"
              className={styles.chip}
              data-current={asked?.question === q ? '' : undefined}
              onClick={() => ask(q)}
            >
              {q}
            </button>
          </li>
        ))}
      </ul>

      <div className={styles.live} aria-live="polite">
        {asked ? (
          <section
            key={asked.n}
            className={styles.answer}
            data-testid="ask-answer"
            data-matched={asked.result.matched ? '' : undefined}
            aria-label="Answer"
          >
            <p className={styles.asked}>{asked.question}</p>
            <div className={styles.body}>
              {asked.result.answer.split('\n').map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>
            {!asked.result.matched ? (
              <p className={styles.miss}>
                A person can answer what the record cannot.{' '}
                <a className={styles.inline} href={mailto}>
                  Email this question to {IDENTITY.email}
                </a>
                . It goes in the subject line.
              </p>
            ) : null}
            <dl className={styles.sources}>
              <dt className={styles.sourcesLabel}>Source</dt>
              {asked.result.sources.map((s) => (
                <dd key={s.href} className={styles.sourceItem}>
                  <Source source={s} />
                </dd>
              ))}
            </dl>
            <div className={styles.actions}>
              <button type="button" className={styles.quiet} onClick={copyLink}>
                {copied ? 'Copied' : 'Copy link'}
              </button>
              <span className={styles.note}>Matched against the record on this site. No model.</span>
            </div>
          </section>
        ) : null}
      </div>

      {earlier.length ? (
        <div className={styles.history}>
          <p className={styles.historyLabel}>Asked this session</p>
          <ul className={styles.historyList}>
            {earlier.map((q) => (
              <li key={q}>
                <button type="button" className={styles.historyItem} onClick={() => ask(q)}>
                  {q}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
