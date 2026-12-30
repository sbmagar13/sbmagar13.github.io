'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { dayIndex, dayLabelFor, parseChallenge, readStore, writeStore } from '@/components/Play/lib';
import { useReducedMotion, useStored } from '@/components/Play/hooks';
import Keys from '@/components/Play/Keys';
import ShareButton from '@/components/Play/ShareButton';
import ShareImage from '@/components/Play/ShareImage';
import { unlockDiscovery } from '@/lib/discoveries';
import shared from '@/components/Play/play.module.css';
import styles from './game.module.css';
import { factFor } from './facts';
import {
  N,
  TB,
  type Board,
  type Challenge,
  type Dir,
  type Rng,
  type Tile,
  announce,
  bare,
  blocks,
  canMove,
  challengeBanner,
  challengeFor,
  challengeText,
  countedRng,
  dailyKey,
  dailyRng,
  dirForKey,
  dirForSwipe,
  fmtMoves,
  fmtSize,
  fmtTile,
  isSaved,
  maxTile,
  newBoard,
  parseBoard,
  quip,
  savedBoard,
  shareLine,
  shift,
  spawn,
  sum,
  tileAt,
  toSaved,
  versusLine,
} from './logic';

type Mode = 'daily' | 'free';
// 'finished' is a daily the player closed after reaching a terabyte.
type Phase = 'playing' | 'won' | 'over' | 'finished';

interface Snapshot {
  board: Board;
  score: number;
  moves: number;
  // Where the random stream stood, so an undone move replays the same.
  draws: number;
}

interface Game {
  mode: Mode;
  // The day the board belongs to: today's dayIndex when it was dealt.
  day: number;
  // The source of the spawns. It is mutable, so moves are worked out in
  // event handlers and never inside a state updater.
  rng: Rng;
  board: Board;
  score: number;
  moves: number;
  phase: Phase;
  // The terabyte card has been shown this game; it does not come back.
  reached: boolean;
  // The biggest size seen this game. The fact strip follows it.
  peak: number;
  // The position before the last move, while an undo is still available.
  undo: Snapshot | null;
  undoLeft: boolean;
  // What the live region says.
  say: string;
}

interface Best {
  score: number;
  tile: number;
  moves: number;
}

interface Swipe {
  id: number;
  x: number;
  y: number;
  done: boolean;
}

const SWIPE_PX = 24;
const NO_BEST: Best = { score: 0, tile: 0, moves: 0 };
// How long the merged total takes to count from the old value to the new.
const TICK_MS = 300;
// Where the board nudges when a move finds the wall, in px.
const NUDGE: Record<Dir, [number, number]> = { left: [-2, 0], right: [2, 0], up: [0, -2], down: [0, 2] };

// Two names for one animation, so a repeat of the same event runs it again.
function alt(n: number): 'a' | 'b' {
  return n % 2 ? 'a' : 'b';
}

// The merged total. After a merge it counts from the old total to the new
// over a short beat instead of jumping; anything else (an undo, a new
// board) shows the value as it is.
function Ticking({ value, tick, reduced }: { value: number; tick: { to: number } | null; reduced: boolean }) {
  const [shown, setShown] = useState(value);
  const shownRef = useRef(value);
  useEffect(() => {
    const start = shownRef.current;
    if (!tick || reduced || tick.to !== value || start >= value) {
      shownRef.current = value;
      setShown(value);
      return;
    }
    const t0 = performance.now();
    let id = requestAnimationFrame(function step(now: number) {
      const k = Math.min(1, (now - t0) / TICK_MS);
      const v = Math.round(start + (value - start) * (1 - (1 - k) * (1 - k)));
      shownRef.current = v;
      setShown(v);
      if (k < 1) id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [value, tick, reduced]);
  return <>{fmtSize(shown)}</>;
}
const ROWS = Array.from({ length: N }, (_, i) => i);
const KEYS = [
  { keys: ['←', '→', '↑', '↓'], does: 'slide' },
  { keys: ['h', 'j', 'k', 'l'], does: 'slide too' },
  { keys: ['u'], does: 'undo' },
];

function start(mode: Mode, day: number, rng: Rng, board: Board, say: string): Game {
  return {
    mode,
    day,
    rng,
    board,
    score: 0,
    moves: 0,
    phase: 'playing',
    reached: false,
    peak: maxTile(board.tiles),
    undo: null,
    undoLeft: true,
    say,
  };
}

function freshDaily(day: number, say: string): Game {
  const rng = dailyRng(day);
  return start('daily', day, rng, newBoard(rng.next), say);
}

function freshFree(say: string, board?: Board): Game {
  const rng = countedRng(Math.random);
  return start('free', dayIndex(), rng, board ?? newBoard(rng.next), say);
}

// Today's board: where it was left, or dealt afresh.
function loadDaily(day: number): Game {
  const saved = readStore<unknown>(dailyKey(day), null);
  if (!isSaved(saved)) return freshDaily(day, '');
  const board = savedBoard(saved);
  const top = maxTile(board.tiles);
  const phase: Phase = !saved.done ? 'playing' : canMove(board.tiles) ? 'finished' : 'over';
  return {
    mode: 'daily',
    day,
    rng: dailyRng(day, saved.draws),
    board,
    score: saved.score,
    moves: saved.moves,
    phase,
    reached: top >= TB,
    peak: Math.max(top, saved.tile),
    undo: null,
    undoLeft: true,
    say: '',
  };
}

function plain(board: Board): Board {
  return { ...board, ghosts: [], tiles: board.tiles.map(bare) };
}

function closed(phase: Phase): boolean {
  return phase === 'over' || phase === 'finished';
}

export default function Game() {
  const reduced = useReducedMotion();
  // Free play's best run. The daily keeps its own entry per day.
  const [best, setBest] = useStored<Best>('play:bytes:best', NO_BEST);
  // The board depends on the date and on storage, so it is dealt after
  // mount; the server render shows the empty grid.
  const [game, setGameState] = useState<Game | null>(null);
  // A ?c= link: somebody's merged total on a daily board, usually today's.
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  // The same game, readable synchronously from event handlers.
  const live = useRef<Game | null>(null);
  // The other mode's game, kept while this one is on the table.
  const parked = useRef<Partial<Record<Mode, Game>>>({});
  const boardRef = useRef<HTMLDivElement>(null);
  const swipe = useRef<Swipe | null>(null);
  // The last merge, for the count and the flash in the bar.
  const [tick, setTick] = useState<{ to: number; n: number } | null>(null);
  // The last move that found the wall, for the nudge.
  const [nudge, setNudge] = useState<{ dir: Dir; n: number } | null>(null);

  const commit = useCallback((g: Game) => {
    live.current = g;
    setGameState(g);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (process.env.NODE_ENV === 'development') {
      const board = parseBoard(params.get('board'));
      if (board) {
        commit(freshFree('', board));
        return;
      }
    }
    // A challenge of today's board is today's board with a target. One from
    // another day is dealt in memory only: never stored, never resumed.
    const today = dayIndex();
    const c = challengeFor(parseChallenge(params.get('c')), today);
    setChallenge(c);
    commit(c && c.day !== today ? freshDaily(c.day, '') : loadDaily(today));
  }, [commit]);

  // Today's board is written after every move, and only today's.
  useEffect(() => {
    if (!game || game.mode !== 'daily' || game.day !== dayIndex()) return;
    writeStore(dailyKey(game.day), toSaved(game.board, game.score, game.moves, closed(game.phase), game.rng.draws));
  }, [game]);

  // The stamp, once, when the card goes up.
  useEffect(() => {
    if (game?.phase === 'won') unlockDiscovery('terabyte');
  }, [game?.phase]);

  // Beating the target earns a stamp once an end card is up.
  useEffect(() => {
    if (!game || !challenge || game.mode !== 'daily' || game.phase === 'playing') return;
    if (game.score > challenge.score) unlockDiscovery('beat-it');
  }, [game, challenge]);

  // Remember the best free run as it happens, so a closed tab still counts.
  useEffect(() => {
    if (!game || game.mode !== 'free') return;
    const tile = maxTile(game.board.tiles);
    if (game.score > best.score || (game.score === best.score && tile > best.tile)) {
      setBest({ score: game.score, tile, moves: game.moves });
    }
  }, [game, best, setBest]);

  const focusBoard = () => boardRef.current?.focus();

  const move = useCallback(
    (dir: Dir) => {
      const g = live.current;
      if (!g || g.phase !== 'playing') return;
      const s = shift(g.board, dir);
      if (!s.moved) {
        commit({ ...g, say: `Nothing moves ${dir}` });
        setNudge((prev) => ({ dir, n: (prev?.n ?? 0) + 1 }));
        return;
      }
      const draws = g.rng.draws;
      const board = spawn(s.board, g.rng.next);
      const score = g.score + sum(s.merges);
      if (s.merges.length > 0) setTick((prev) => ({ to: score, n: (prev?.n ?? 0) + 1 }));
      const top = maxTile(board.tiles);
      const hitTb = !g.reached && top >= TB;
      const stuck = !canMove(board.tiles);
      commit({
        ...g,
        board,
        score,
        moves: g.moves + 1,
        phase: hitTb ? 'won' : stuck ? 'over' : 'playing',
        reached: g.reached || hitTb,
        peak: Math.max(g.peak, top),
        undo: g.undoLeft ? { board: g.board, score: g.score, moves: g.moves, draws } : null,
        say: announce(dir, s.merges, score),
      });
    },
    [commit],
  );

  const undo = useCallback(() => {
    const g = live.current;
    if (!g || !g.undo || !g.undoLeft || g.phase === 'won' || g.phase === 'finished') return;
    const { board, score, moves, draws } = g.undo;
    // The daily's stream rewinds with the board, so the move replays the same.
    const rng = g.mode === 'daily' ? dailyRng(g.day, draws) : g.rng;
    commit({
      ...g,
      rng,
      board: plain(board),
      score,
      moves,
      phase: 'playing',
      undo: null,
      undoLeft: false,
      say: 'Undid the last move',
    });
    boardRef.current?.focus();
  }, [commit]);

  // A daily deals its own day again, which is today's unless a challenge
  // brought another day's board.
  const startOver = () => {
    const g = live.current;
    if (!g) return;
    commit(
      g.mode === 'daily'
        ? freshDaily(challenge?.day ?? dayIndex(), 'Board dealt again, two tiles')
        : freshFree('New board, two tiles'),
    );
    focusBoard();
  };

  // A board from another day is forgotten on the way out; the link brings
  // it back. The address loses the query so a reload shows today's.
  const leaveChallenge = () => {
    if (!challenge || challenge.day === dayIndex()) return;
    setChallenge(null);
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname);
  };

  const backToToday = () => {
    leaveChallenge();
    commit({ ...loadDaily(dayIndex()), say: "Today's board" });
    focusBoard();
  };

  const keepGoing = () => {
    const g = live.current;
    if (!g || g.phase !== 'won') return;
    commit({ ...g, phase: canMove(g.board.tiles) ? 'playing' : 'over', say: 'Board open again' });
    focusBoard();
  };

  const finish = () => {
    const g = live.current;
    if (!g || g.mode !== 'daily' || !g.reached || closed(g.phase)) return;
    commit({ ...g, phase: 'finished', undo: null, say: 'Finished for today' });
  };

  // The other board comes back as it was; a daily from an earlier day does
  // not, since midnight has dealt a new one.
  const switchMode = (mode: Mode) => {
    const g = live.current;
    if (!g || g.mode === mode) return;
    leaveChallenge();
    parked.current[g.mode] = g;
    const today = dayIndex();
    const p = parked.current[mode];
    const next = mode === 'daily' ? (p && p.day === today ? p : loadDaily(today)) : (p ?? freshFree(''));
    commit({ ...next, say: mode === 'daily' ? "Today's board" : 'Free play' });
    focusBoard();
  };

  // Keys act when the board, or nothing in particular, has focus. A focused
  // input, link or button keeps its own keys.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = document.activeElement;
      const free = !el || el === document.body || el === document.documentElement;
      if (!free && !boardRef.current?.contains(el)) return;
      if (e.key === 'u' || e.key === 'U') {
        e.preventDefault();
        undo();
        return;
      }
      const dir = dirForKey(e.key);
      if (!dir) return;
      e.preventDefault();
      move(dir);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move, undo]);

  // One swipe, one move: the gesture fires as soon as it is long enough and
  // then waits for the finger to lift.
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    swipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY, done: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = swipe.current;
    if (!s || s.done || e.pointerId !== s.id) return;
    const dir = dirForSwipe(e.clientX - s.x, e.clientY - s.y, SWIPE_PX);
    if (!dir) return;
    s.done = true;
    move(dir);
  };
  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (swipe.current?.id === e.pointerId) swipe.current = null;
  };

  const tiles = game?.board.tiles ?? [];
  const ghosts = game?.board.ghosts ?? [];
  // Ghosts carry older ids than the tile that replaced them, so sorting by
  // id keeps DOM order stable (no node moves, so no broken transitions) and
  // paints a merged tile over the pair it came from.
  const drawn: (Tile & { ghost?: boolean })[] = [...ghosts.map((t) => ({ ...t, ghost: true })), ...tiles].sort(
    (a, b) => a.id - b.id,
  );
  const top = maxTile(tiles);
  const score = game?.score ?? 0;
  const moves = game?.moves ?? 0;
  const phase: Phase = game?.phase ?? 'playing';
  const mode: Mode = game?.mode ?? 'daily';
  const inDaily = mode === 'daily';
  const ready = game !== null;
  const canUndo = ready && game.undo !== null && game.undoLeft && phase !== 'won' && phase !== 'finished';
  const label = game && inDaily ? dayLabelFor(game.day) : '';
  const share = shareLine(score, moves, top, inDaily ? label : undefined);
  // A daily board from another day (a challenge link): played and compared,
  // never written as today's.
  const foreign = ready && inDaily && game.day !== dayIndex();
  // The challenge belongs to the daily board; free play has no target.
  const target = inDaily && challenge ? challenge.score : null;
  const versus = target !== null && phase !== 'playing' ? <p className={shared.versus}>{versusLine(score, target)}</p> : null;
  const dare =
    ready && inDaily && score > 0 ? (
      <ShareButton
        text={challengeText(game.day, score, !foreign)}
        title="Bytes"
        label="Copy challenge link"
        onShare={() => unlockDiscovery('challenger')}
      />
    ) : null;
  // The picture of a daily result, beside "Copy result" on its end cards.
  const card =
    ready && inDaily ? (
      <ShareImage
        slug="bytes"
        title="Bytes"
        label={label}
        grid={blocks(top)}
        lines={[`Best tile ${fmtTile(top)}`, `${fmtSize(score)} merged in ${fmtMoves(moves)}`]}
      />
    ) : null;
  const todayBtn = foreign ? (
    <button type="button" className={shared.btn} onClick={backToToday}>
      Today&apos;s board
    </button>
  ) : null;
  const peak = game?.peak ?? 0;
  const fact = factFor(peak);
  const topFact = factFor(top);
  const ladder = 'The ladder here is binary: 1024 GB make 1 TB, so a GB on a tile is 2^30 bytes. Drive makers count in thousands.';

  return (
    <div className={styles.wrap}>
      {target !== null ? (
        <div className={shared.challenge} role="note">
          <span className={shared.challengeTitle}>A challenge</span>
          <span className={shared.challengeBody}>{challengeBanner(target, !foreign, label)}</span>
        </div>
      ) : null}

      <div className={styles.modes} role="group" aria-label="Board">
        <button type="button" className={styles.mode} aria-pressed={inDaily} onClick={() => switchMode('daily')}>
          {foreign ? `Board from ${label}` : "Today's board"}
        </button>
        <button type="button" className={styles.mode} aria-pressed={!inDaily} onClick={() => switchMode('free')}>
          Free play
        </button>
      </div>
      <p className={styles.head}>
        {foreign ? (
          <>
            The board from <span className={styles.mono}>{label}</span>, as everyone had it that day. Nothing here is
            kept.
          </>
        ) : inDaily ? (
          <>
            Today&apos;s board
            {label ? (
              <>
                , <span className={styles.mono}>{label}</span>
              </>
            ) : null}
            . The same tiles for everyone, kept until midnight.
          </>
        ) : (
          'Free play. Your best is kept, the board is not.'
        )}
      </p>

      <div
        ref={boardRef}
        className={[shared.board, styles.board, reduced ? styles.still : '', closed(phase) ? styles.over : ''].join(' ')}
        data-won={phase === 'won' ? '' : undefined}
        style={
          nudge
            ? ({ '--nx': `${NUDGE[nudge.dir][0]}px`, '--ny': `${NUDGE[nudge.dir][1]}px` } as CSSProperties)
            : undefined
        }
        data-nudge={nudge && !reduced ? alt(nudge.n) : undefined}
        role="grid"
        aria-label="Bytes board, 4 rows of 4 storage tiles"
        aria-rowcount={N}
        aria-colcount={N}
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div className={styles.inner}>
          <div className={styles.cells}>
            {ROWS.map((r) => (
              <div key={r} role="row" className={styles.row}>
                {ROWS.map((c) => {
                  const t = tileAt(tiles, r, c);
                  return (
                    <div
                      key={c}
                      role="gridcell"
                      className={styles.cell}
                      aria-label={t ? fmtTile(t.v) : 'empty'}
                      aria-rowindex={r + 1}
                      aria-colindex={c + 1}
                    />
                  );
                })}
              </div>
            ))}
          </div>
          <div className={styles.tiles} aria-hidden>
            {drawn.map((t) => {
              const label = fmtTile(t.v);
              return (
                <div
                  key={t.id}
                  className={[
                    styles.tile,
                    t.ghost ? styles.ghost : '',
                    t.merged ? styles.merged : '',
                    t.fresh ? styles.fresh : '',
                  ].join(' ')}
                  style={{ '--r': t.r, '--c': t.c } as CSSProperties}
                  data-v={t.v}
                  data-len={label.length}
                  data-tb={t.v >= TB ? '' : undefined}
                >
                  <span className={styles.face}>{label}</span>
                </div>
              );
            })}
          </div>
          <div className={styles.veil} />
        </div>
      </div>

      <ul className={shared.bar}>
        <li>
          <span className={shared.barLabel}>Merged</span>
          <span className={`${shared.barValue} ${styles.score}`} data-flash={tick && !reduced ? alt(tick.n) : undefined}>
            <Ticking value={score} tick={tick} reduced={reduced} />
          </span>
        </li>
        <li>
          <span className={shared.barLabel}>Moves</span>
          <span className={shared.barValue}>{moves}</span>
        </li>
        <li>
          <span className={shared.barLabel}>Biggest tile</span>
          <span className={`${shared.barValue} ${top >= TB ? shared.barValueLive : ''}`}>{ready ? fmtTile(top) : ''}</span>
        </li>
        {!inDaily && best.score > 0 ? (
          <li>
            <span className={shared.barLabel}>Your best</span>
            <span className={shared.barValue}>
              {fmtSize(best.score)} merged, {fmtTile(best.tile)} tile
            </span>
          </li>
        ) : null}
      </ul>
      <p className={shared.srOnly} aria-live="polite">
        {game?.say ?? ''}
      </p>

      {/* A line about the biggest size so far, the first time it turns up. Once
          the game is closed the end card carries it instead. */}
      <div className={styles.fact} role="note" hidden={closed(phase)}>
        {fact && !closed(phase) ? (
          <p key={peak} className={styles.factText}>
            <span className={styles.factSize}>{fmtTile(peak)}</span>
            {fact}
          </p>
        ) : null}
      </div>

      {phase === 'won' ? (
        <div className={`${shared.result} ${styles.late}`} role="status">
          <h2 className={shared.resultTitle}>1 TB. The cloud bill has noticed.</h2>
          <p className={shared.resultBody}>
            {quip(top)} {fmtSize(score)} merged in {fmtMoves(moves)}, and the board still has room.
          </p>
          {versus}
          <div className={shared.btnRow}>
            <button type="button" className={shared.btnPrimary} onClick={keepGoing}>
              Keep going
            </button>
            {inDaily ? (
              <button type="button" className={shared.btn} onClick={finish}>
                {foreign ? 'Finish' : 'Finish for today'}
              </button>
            ) : (
              <button type="button" className={shared.btn} onClick={startOver}>
                Start over
              </button>
            )}
            <ShareButton text={share} title="Bytes" />
            {dare}
          </div>
        </div>
      ) : null}

      {phase === 'over' ? (
        <div className={shared.result} role="status">
          <h2 className={shared.resultTitle}>No room left. This is how every disk ends.</h2>
          <p className={shared.resultBody}>
            {quip(top)}
            {topFact ? ` ${topFact}` : ''}
          </p>
          <p className={shared.resultMono}>
            {blocks(top)} {fmtTile(top)}
            {'\n'}
            {fmtSize(score)} merged in {fmtMoves(moves)}, best tile {fmtTile(top)}
          </p>
          {versus}
          <div className={shared.btnRow}>
            {inDaily ? (
              <ShareButton text={share} title="Bytes" />
            ) : (
              <button type="button" className={shared.btnPrimary} onClick={startOver}>
                Start over
              </button>
            )}
            {card}
            {dare}
            {canUndo ? (
              <button type="button" className={shared.btn} onClick={undo}>
                Undo last move
              </button>
            ) : null}
            {todayBtn}
            {inDaily ? (
              <button type="button" className={shared.btn} onClick={() => switchMode('free')}>
                Free play
              </button>
            ) : (
              <ShareButton text={share} title="Bytes" />
            )}
          </div>
          <p className={shared.note}>
            {foreign ? "Today's board is a button away. " : inDaily ? 'A new board arrives at midnight. ' : ''}
            {ladder}
          </p>
        </div>
      ) : null}

      {phase === 'finished' ? (
        <div className={shared.result} role="status">
          <h2 className={shared.resultTitle}>
            Filed {foreign ? '' : 'for today '}at {fmtTile(top)}.
          </h2>
          <p className={shared.resultBody}>
            {quip(top)}
            {topFact ? ` ${topFact}` : ''}
          </p>
          <p className={shared.resultMono}>
            {blocks(top)} {fmtTile(top)}
            {'\n'}
            {fmtSize(score)} merged in {fmtMoves(moves)}, best tile {fmtTile(top)}
          </p>
          {versus}
          <div className={shared.btnRow}>
            <ShareButton text={share} title="Bytes" />
            {card}
            {dare}
            {todayBtn}
            <button type="button" className={shared.btn} onClick={() => switchMode('free')}>
              Free play
            </button>
          </div>
          <p className={shared.note}>
            {foreign ? "Today's board is a button away. " : 'A new board arrives at midnight. '}
            {ladder}
          </p>
        </div>
      ) : null}

      {phase === 'playing' ? (
        <>
          <div className={`${shared.btnRow} ${styles.controls}`}>
            <button type="button" className={shared.btn} onClick={undo} disabled={!canUndo}>
              Undo
              <kbd className={`${shared.kbd} ${styles.key}`}>u</kbd>
            </button>
            <button type="button" className={shared.btn} onClick={startOver} disabled={!ready}>
              Start over
            </button>
            {inDaily && game?.reached ? (
              <button type="button" className={shared.btn} onClick={finish}>
                {foreign ? 'Finish' : 'Finish for today'}
              </button>
            ) : null}
            {todayBtn}
          </div>
          <Keys items={KEYS} />
        </>
      ) : null}
    </div>
  );
}
