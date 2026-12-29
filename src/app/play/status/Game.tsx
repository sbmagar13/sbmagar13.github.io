'use client';

// Status: eight everyday situations a day, four HTTP status codes each, or
// the three digits typed from memory. Tap or type the one it ends in, read
// the one dry line about it, move on. The picking, scoring and share text
// live in logic.ts; this file is state and drawing.

import { type FormEvent, Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { dayIndex, dayLabelFor, mulberry32, parseChallenge, seedForDay } from '@/components/Play/lib';
import { useReducedMotion, useStored } from '@/components/Play/hooks';
import Keys, { type KeyHint } from '@/components/Play/Keys';
import ShareButton from '@/components/Play/ShareButton';
import ShareImage from '@/components/Play/ShareImage';
import { unlockDiscovery } from '@/lib/discoveries';
import shared from '@/components/Play/play.module.css';
import styles from './game.module.css';
import { CODES } from './content';
import {
  ROUNDS,
  SLUG,
  type AnswerMode,
  type Challenge,
  type Question,
  type Result,
  type Streak,
  blocks,
  challengeBanner,
  challengeText,
  challengeValid,
  classContrast,
  classOf,
  cleanTyped,
  codeInfo,
  codeTitle,
  dailyQuestions,
  isRight,
  nextStreak,
  parseTyped,
  pickQuestions,
  quip,
  resultTitle,
  score,
  shareCard,
  shareLine,
  streakLine,
  verdictText,
  versus,
} from './logic';

type Mode = 'daily' | 'practice';
type Phase = 'ask' | 'reveal' | 'done';

interface Round {
  questions: Question[];
  idx: number;
  picks: number[];
  phase: Phase;
  // Fixed by the first answer; null while the toggle is still open.
  answerMode: AnswerMode | null;
}

const CLASS_LABEL: Record<number, string> = {
  1: 'hold on',
  2: 'it worked',
  3: 'look over there',
  4: 'that was you',
  5: 'that was us',
};

const OPTION_KEYS: KeyHint[] = [
  { keys: ['1', 'to', '4'], does: 'pick' },
  { keys: ['Enter'], does: 'next' },
];
const TYPED_KEYS: KeyHint[] = [
  { keys: ['0', 'to', '9'], does: 'type the code' },
  { keys: ['Enter'], does: 'submit, then next' },
];

function fresh(questions: Question[]): Round {
  return { questions, idx: 0, picks: [], phase: 'ask', answerMode: null };
}

// Two names for one animation, so a repeat of the same event runs it again.
function alt(n: number): 'a' | 'b' {
  return n % 2 ? 'a' : 'b';
}

// How long the old prompt stays while the new one rises in, in ms.
const PROMPT_OUT_MS = 120;

export default function Game() {
  const reduced = useReducedMotion();
  // Today's questions depend on the visitor's calendar (and on a challenge
  // link), so they are picked after mount; the server render is an empty card.
  const [today, setToday] = useState<number | null>(null);
  const [puzzleDay, setPuzzleDay] = useState<number | null>(null);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [debug, setDebug] = useState(false);
  const [mode, setMode] = useState<Mode>('daily');
  const [daily, setDaily] = useState<Round | null>(null);
  const [practice, setPractice] = useState<Round | null>(null);
  const [ready, setReady] = useState(false);
  const [stored, setStored] = useStored<Result | null>(
    today === null ? 'play:status:pending' : `play:status:${today}`,
    null,
  );
  const [streak, setStreak] = useStored<Streak | null>('play:status:streak', null);
  // The last way of answering, remembered between visits.
  const [prefRaw, setPref] = useStored<AnswerMode>('play:status:mode', 'options');
  const pref: AnswerMode = prefRaw === 'typed' ? 'typed' : 'options';
  // What is in the typed field right now.
  const [typed, setTyped] = useState('');

  useEffect(() => {
    const t = dayIndex();
    const params = new URLSearchParams(window.location.search);
    const c = parseChallenge(params.get('c'));
    const valid = challengeValid(c, t);
    const day = valid ? c.day : t;
    setToday(t);
    setPuzzleDay(day);
    setChallenge(valid ? c : null);
    setDebug(params.get('debug') === '1');
    setDaily(fresh(dailyQuestions(seedForDay(SLUG, day))));
  }, []);
  // Ready in the same commit as the stored result loads, so a finished day
  // never flashes its first question.
  useEffect(() => {
    if (today !== null) setReady(true);
  }, [today]);

  const isToday = puzzleDay !== null && puzzleDay === today;

  // A finished daily (or a challenge of today's puzzle) is remembered, the
  // streak moves on, and the stamps are handed out once.
  const celebrated = useRef(false);
  useEffect(() => {
    if (!daily || daily.phase !== 'done') return;
    const n = score(daily.questions, daily.picks);
    if (!celebrated.current) {
      celebrated.current = true;
      if (n === ROUNDS) unlockDiscovery('status-perfect');
      if (challenge && n > challenge.score) unlockDiscovery('beat-it');
    }
    if (isToday && today !== null && !stored) {
      const result: Result =
        daily.answerMode === 'typed' ? { score: n, picks: daily.picks, mode: 'typed' } : { score: n, picks: daily.picks };
      setStored(result);
      setStreak((prev) => nextStreak(prev, today));
    }
  }, [daily, challenge, isToday, today, stored, setStored, setStreak]);

  const setCurrent = mode === 'practice' ? setPractice : setDaily;
  const touched = useRef(false);
  const prefRef = useRef(pref);
  prefRef.current = pref;
  const typedRef = useRef(typed);
  typedRef.current = typed;
  const inputRef = useRef<HTMLInputElement>(null);

  const pick = useCallback(
    (code: number) => {
      touched.current = true;
      setCurrent((prev) => {
        if (!prev || prev.phase !== 'ask') return prev;
        return {
          ...prev,
          picks: [...prev.picks, code],
          phase: 'reveal',
          answerMode: prev.answerMode ?? prefRef.current,
        };
      });
    },
    [setCurrent],
  );

  const submitTyped = useCallback(() => {
    const n = parseTyped(typedRef.current);
    if (n !== null) pick(n);
  }, [pick]);

  const onSubmit = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      submitTyped();
    },
    [submitTyped],
  );

  // Digits pressed anywhere on the page land in the field.
  const typeDigit = useCallback((d: string) => {
    touched.current = true;
    setTyped((prev) => cleanTyped(prev + d));
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  const eraseDigit = useCallback(() => {
    setTyped((prev) => prev.slice(0, -1));
  }, []);

  const next = useCallback(() => {
    touched.current = true;
    setTyped('');
    setCurrent((prev) => {
      if (!prev || prev.phase !== 'reveal') return prev;
      if (prev.idx + 1 < prev.questions.length) return { ...prev, idx: prev.idx + 1, phase: 'ask' };
      return { ...prev, phase: 'done' };
    });
  }, [setCurrent]);

  const startPractice = useCallback(() => {
    const seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
    setTyped('');
    setPractice(fresh(pickQuestions(mulberry32(seed))));
    setMode('practice');
  }, []);

  const stopPractice = useCallback(() => {
    setMode('daily');
    setPractice(null);
  }, []);

  const chooseMode = useCallback(
    (m: AnswerMode) => {
      setPref(m);
      // The field arrives with the next render; typing can start at once.
      if (m === 'typed') requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
    },
    [setPref],
  );

  // ---- what is on screen ---------------------------------------------------

  const round = mode === 'practice' ? practice : daily;
  const finishedBefore = mode === 'daily' && isToday && stored !== null;
  const showEnd = ready && round !== null && (finishedBefore || round.phase === 'done');
  const q: Question | null = ready && round && !showEnd ? (round.questions[round.idx] ?? null) : null;
  const phase: Phase = showEnd ? 'done' : (round?.phase ?? 'ask');
  const idx = round?.idx ?? 0;
  const lastPick = round && phase === 'reveal' ? round.picks[round.picks.length - 1] : null;
  const rightSoFar = round ? score(round.questions, round.picks) : 0;
  // How this round is answered: locked by the first answer, the remembered
  // preference until then.
  const answerMode: AnswerMode = round?.answerMode ?? pref;
  const canToggle = q !== null && phase === 'ask' && round !== null && round.picks.length === 0;
  const right = q !== null && lastPick !== null && lastPick === q.answer;
  const contrast = q && phase === 'reveal' && lastPick !== null && !right ? classContrast(lastPick, q.answer) : null;

  // The prompt crosses over on Next: the old line fades out where it was
  // while the new one rises in. The ghost is the old line, kept for a beat.
  const promptKey = q ? `${mode}:${idx}` : 'none';
  const [ghost, setGhost] = useState<{ key: string; text: string } | null>(null);
  const lastPrompt = useRef<{ key: string; text: string } | null>(null);
  useEffect(() => {
    const prev = lastPrompt.current;
    lastPrompt.current = q ? { key: promptKey, text: q.prompt } : null;
    if (!q || !prev || prev.key === promptKey || reduced) return;
    setGhost(prev);
    const id = window.setTimeout(() => setGhost(null), PROMPT_OUT_MS + 20);
    return () => window.clearTimeout(id);
  }, [promptKey, q, reduced]);

  // The running count flashes when it goes up.
  const [rightFlash, setRightFlash] = useState(0);
  const prevRight = useRef(rightSoFar);
  useEffect(() => {
    if (rightSoFar > prevRight.current) setRightFlash((k) => k + 1);
    prevRight.current = rightSoFar;
  }, [rightSoFar]);

  const endPicks = finishedBefore && stored ? stored.picks : (round?.picks ?? []);
  const endScore = finishedBefore && stored ? stored.score : round ? score(round.questions, round.picks) : 0;
  const endTyped = finishedBefore && stored ? stored.mode === 'typed' : round?.answerMode === 'typed';
  const missed = new Set<number>();
  if (showEnd && round) {
    round.questions.forEach((question, i) => {
      if (!isRight(round.questions, endPicks, i)) missed.add(question.answer);
    });
  }

  // Keys: 1 to 4 answer (or digits fill the field), Enter or Space moves on.
  // A focused button or field handles its own keys, so those are left alone.
  const act = useRef({
    pick,
    next,
    submitTyped,
    typeDigit,
    eraseDigit,
    phase,
    answerMode,
    options: q?.options ?? [],
    live: q !== null,
  });
  act.current = { pick, next, submitTyped, typeDigit, eraseDigit, phase, answerMode, options: q?.options ?? [], live: q !== null };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      const tag = t?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t?.isContentEditable) return;
      const a = act.current;
      if (!a.live) return;
      if (a.phase === 'ask') {
        if (a.answerMode === 'options') {
          if (/^[1-4]$/.test(e.key)) {
            const code = a.options[Number(e.key) - 1];
            if (code !== undefined) {
              a.pick(code);
              e.preventDefault();
            }
          }
          return;
        }
        if (/^[0-9]$/.test(e.key)) {
          a.typeDigit(e.key);
          e.preventDefault();
          return;
        }
        if (e.key === 'Backspace') {
          a.eraseDigit();
          e.preventDefault();
          return;
        }
        if (e.key === 'Enter' && tag !== 'BUTTON' && tag !== 'A') {
          a.submitTyped();
          e.preventDefault();
        }
        return;
      }
      if (a.phase === 'reveal' && (e.key === 'Enter' || e.key === ' ')) {
        if (tag === 'BUTTON' || tag === 'A') return;
        a.next();
        e.preventDefault();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // Focus follows the action once the player has started: the next question
  // (or the field, when typing) when one arrives, the Next button on a reveal.
  const promptRef = useRef<HTMLParagraphElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!touched.current) return;
    if (phase === 'reveal') nextRef.current?.focus({ preventScroll: true });
    else if (phase === 'ask') {
      if (act.current.answerMode === 'typed') inputRef.current?.focus({ preventScroll: true });
      else promptRef.current?.focus({ preventScroll: true });
    }
  }, [phase, idx, mode]);

  // The list only exists once the round is over, which is after the browser
  // has already looked for the fragment, so the palette's deep link gets a
  // hand.
  useEffect(() => {
    if (!showEnd || window.location.hash !== '#status-list') return;
    document.getElementById('status-list')?.scrollIntoView({ block: 'start' });
  }, [showEnd]);

  const live = q
    ? phase === 'reveal' && lastPick !== null
      ? verdictText(right, q.answer, lastPick)
      : answerMode === 'typed'
        ? `Question ${idx + 1} of ${ROUNDS}. ${q.prompt} Type the three digits.`
        : `Question ${idx + 1} of ${ROUNDS}. ${q.prompt} The codes are ${q.options.join(', ')}.`
    : '';

  const label = puzzleDay !== null ? dayLabelFor(puzzleDay) : '';
  const streakText = today !== null ? streakLine(streak, today) : null;

  return (
    <div className={[styles.wrap, reduced ? styles.still : ''].join(' ')}>
      {challenge && today !== null ? (
        <div className={shared.challenge} role="note">
          <span className={shared.challengeTitle}>A challenge</span>
          <span className={shared.challengeBody}>{challengeBanner(challenge, today)}</span>
        </div>
      ) : null}

      <div className={styles.head}>
        <p className={styles.headLine}>
          {mode === 'practice' ? (
            'Practice, not kept'
          ) : challenge && !isToday ? (
            <>
              Questions from <span className={styles.mono}>{label}</span>
            </>
          ) : (
            <>
              Today&rsquo;s questions, <span className={styles.mono}>{ready ? label : ''}</span>
            </>
          )}
        </p>
        {mode === 'practice' ? (
          <button type="button" className={styles.headLink} onClick={stopPractice}>
            Back to today&rsquo;s result
          </button>
        ) : null}
      </div>

      {!showEnd ? (
        <div className={styles.topRow}>
          <ul className={`${shared.bar} ${styles.stats}`}>
            <li>
              <span className={shared.barLabel}>Question</span>
              <span className={shared.barValue}>{ready ? `${Math.min(idx + 1, ROUNDS)} / ${ROUNDS}` : ''}</span>
            </li>
            <li>
              <span className={shared.barLabel}>Right so far</span>
              <span
                className={`${shared.barValue} ${styles.count}`}
                data-flash={rightFlash > 0 && !reduced ? alt(rightFlash) : undefined}
              >
                {ready ? rightSoFar : ''}
              </span>
            </li>
          </ul>
          <div className={styles.modes} role="group" aria-label="How to answer">
            <button
              type="button"
              className={styles.mode}
              aria-pressed={answerMode === 'options'}
              disabled={!canToggle}
              onClick={() => chooseMode('options')}
            >
              Four options
            </button>
            <button
              type="button"
              className={styles.mode}
              aria-pressed={answerMode === 'typed'}
              disabled={!canToggle}
              onClick={() => chooseMode('typed')}
            >
              Type the code
            </button>
          </div>
        </div>
      ) : null}

      {!showEnd ? (
        <div className={styles.card}>
          <p ref={promptRef} tabIndex={-1} className={styles.prompt}>
            {ghost ? (
              <span key={`out:${ghost.key}`} className={styles.promptOut} aria-hidden>
                {ghost.text}
              </span>
            ) : null}
            <span key={promptKey} className={touched.current && !reduced ? styles.promptIn : undefined}>
              {q ? q.prompt : ' '}
            </span>
          </p>
          {answerMode === 'typed' ? (
            <form className={styles.typed} onSubmit={onSubmit}>
              <label htmlFor="status-typed" className={styles.typedLabel}>
                The code
              </label>
              <div className={styles.typedRow}>
                <input
                  id="status-typed"
                  ref={inputRef}
                  className={styles.typedInput}
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  maxLength={3}
                  enterKeyHint="done"
                  value={typed}
                  onChange={(e) => setTyped(cleanTyped(e.target.value))}
                  disabled={!q || phase !== 'ask'}
                  data-state={q && phase === 'reveal' ? (right ? 'right' : 'wrong') : undefined}
                  data-answer={debug && q ? q.answer : undefined}
                  aria-describedby="status-classes"
                />
                <button
                  type="submit"
                  className={`${shared.btnPrimary} ${styles.submit}`}
                  disabled={!q || phase !== 'ask' || parseTyped(typed) === null}
                >
                  Submit
                </button>
              </div>
              <p id="status-classes" className={styles.classes}>
                {[1, 2, 3, 4, 5].map((cls, i) => (
                  <Fragment key={cls}>
                    <span className={styles.classesCode}>{cls}xx</span> {CLASS_LABEL[cls]}
                    {i < 4 ? ', ' : ''}
                  </Fragment>
                ))}
              </p>
            </form>
          ) : (
            <div role="group" aria-label="Four status codes" className={styles.options}>
              {(q?.options ?? [0, 0, 0, 0]).map((code, i) => {
                const state =
                  q && phase === 'reveal'
                    ? code === q.answer
                      ? 'right'
                      : code === lastPick
                        ? 'wrong'
                        : 'dim'
                    : undefined;
                return (
                  <button
                    key={q ? code : i}
                    type="button"
                    className={styles.option}
                    data-state={state}
                    data-answer={debug && q && code === q.answer ? '' : undefined}
                    disabled={!q || phase !== 'ask'}
                    onClick={() => pick(code)}
                  >
                    <span className={styles.key} aria-hidden>
                      {i + 1}
                    </span>
                    <span className={styles.num}>{q ? code : ''}</span>
                    {state === 'right' ? (
                      <span className={shared.srOnly}>, the answer</span>
                    ) : state === 'wrong' ? (
                      <span className={shared.srOnly}>, your pick</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}
          <div className={styles.reveal}>
            {q && phase === 'reveal' && lastPick !== null ? (
              <div className={styles.in}>
                <p className={`${styles.verdict} ${right ? '' : styles.verdictWrong}`}>
                  {right ? 'Right.' : 'Not that one.'}
                </p>
                <p className={styles.line}>
                  <span className={styles.lineCode}>{codeTitle(q.answer)}.</span> {codeInfo(q.answer).line}
                </p>
                {contrast ? <p className={styles.contrast}>{contrast}</p> : null}
                <div className={shared.btnRow}>
                  <button type="button" ref={nextRef} className={shared.btnPrimary} onClick={next}>
                    {idx + 1 < ROUNDS ? 'Next' : 'See the result'}
                  </button>
                </div>
              </div>
            ) : (
              <p className={styles.hint}>
                {ready ? (answerMode === 'typed' ? 'Type the code this ends in.' : 'Pick the code this ends in.') : ' '}
              </p>
            )}
          </div>
        </div>
      ) : null}

      {!showEnd ? <Keys items={answerMode === 'typed' ? TYPED_KEYS : OPTION_KEYS} /> : null}

      <p className={shared.srOnly} aria-live="polite">
        {live}
      </p>

      {showEnd && round && mode === 'daily' && today !== null && puzzleDay !== null ? (
        <section className={shared.result} aria-live="polite">
          <h2 className={shared.resultTitle}>{resultTitle(endScore)}</h2>
          <p className={shared.resultBody}>
            {quip(endScore)} {isToday ? 'Eight new situations arrive at midnight.' : ''}
            {isToday && streakText ? <span className={styles.streak}> {streakText}</span> : null}
          </p>
          {challenge ? <p className={shared.versus}>{versus(endScore, challenge.score)}</p> : null}
          <p className={shared.resultMono} data-share>
            {shareLine(label, round.questions, endPicks, endTyped)}
          </p>
          <div className={shared.btnRow}>
            <ShareButton text={shareCard(label, round.questions, endPicks, endTyped)} title="Status" />
            <ShareImage
              slug="status"
              title="Status"
              label={label}
              grid={blocks(round.questions, endPicks)}
              lines={[`${endScore} out of ${ROUNDS}${endTyped ? ' (typed)' : ''}`]}
            />
            <ShareButton
              text={challengeText(puzzleDay, today, endScore, endTyped)}
              title="Status"
              label="Copy challenge link"
              onShare={() => unlockDiscovery('challenger')}
            />
            <button type="button" className={shared.btnPrimary} onClick={startPractice}>
              Practice
            </button>
          </div>
        </section>
      ) : null}

      {showEnd && round && mode === 'practice' ? (
        <section className={shared.result} aria-live="polite">
          <h2 className={shared.resultTitle}>{resultTitle(endScore)}</h2>
          <p className={shared.resultBody}>
            {quip(endScore)} Practice rounds are not kept.{endTyped ? ' That one was typed.' : ''}
          </p>
          <div className={shared.btnRow}>
            <button type="button" className={shared.btnPrimary} onClick={startPractice}>
              Another practice round
            </button>
            <button type="button" className={shared.btn} onClick={stopPractice}>
              Back to today&rsquo;s result
            </button>
          </div>
        </section>
      ) : null}

      {showEnd ? (
        <section className={styles.list} aria-labelledby="status-list">
          <h2 id="status-list" className={styles.listTitle}>
            The list
          </h2>
          <p className={styles.listLede}>
            Every code in the bank, with the one line worth remembering.
            {missed.size > 0 ? ' The ones you missed this round are marked.' : ''}
          </p>
          {[1, 2, 3, 4, 5].map((cls) => (
            <div key={cls}>
              <h3 className={styles.cls}>
                <span className={styles.clsCode}>{cls}xx</span>, {CLASS_LABEL[cls]}
              </h3>
              <dl className={styles.dl}>
                {CODES.filter((c) => classOf(c.code) === cls).map((c) => (
                  <div key={c.code} className={styles.row}>
                    <dt className={styles.dt}>
                      <span className={styles.dtCode}>{c.code}</span>
                      <span className={styles.dtName}>
                        {c.name}
                        {missed.has(c.code) ? <span className={styles.missed}>missed</span> : null}
                      </span>
                    </dt>
                    <dd className={styles.dd}>{c.line}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
          <p className={shared.note}>
            Codes and names follow RFC 9110, the 2022 HTTP semantics spec, except the ones that live in their own RFC,
            which say so.
          </p>
        </section>
      ) : null}
    </div>
  );
}
