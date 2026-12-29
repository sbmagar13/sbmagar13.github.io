'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { useReducedMotion, useStored } from '@/components/Play/hooks';
import ShareButton from '@/components/Play/ShareButton';
import { unlockDiscovery } from '@/lib/discoveries';
import shared from '@/components/Play/play.module.css';
import styles from './game.module.css';
import {
  N,
  TB,
  type Board,
  type Dir,
  type Tile,
  announce,
  bare,
  blocks,
  canMove,
  dirForKey,
  dirForSwipe,
  fmtMoves,
  fmtSize,
  fmtTile,
  maxTile,
  newBoard,
  parseBoard,
  quip,
  shareLine,
  shift,
  spawn,
  sum,
  tileAt,
} from './logic';

type Phase = 'playing' | 'won' | 'over';

interface Snapshot {
  board: Board;
  score: number;
  moves: number;
}

interface Game {
  board: Board;
  score: number;
  moves: number;
  phase: Phase;
  // The terabyte card has been shown this game; it does not come back.
  reached: boolean;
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
const ROWS = Array.from({ length: N }, (_, i) => i);

function start(board: Board, say: string): Game {
  return { board, score: 0, moves: 0, phase: 'playing', reached: false, undo: null, undoLeft: true, say };
}

function plain(board: Board): Board {
  return { ...board, ghosts: [], tiles: board.tiles.map(bare) };
}

export default function Game() {
  const reduced = useReducedMotion();
  const [best, setBest] = useStored<Best>('play:bytes:best', NO_BEST);
  // The opening tiles are random, so the board is dealt after mount; the
  // server render shows the empty grid.
  const [game, setGame] = useState<Game | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const swipe = useRef<Swipe | null>(null);

  useEffect(() => {
    let board: Board | null = null;
    if (process.env.NODE_ENV === 'development') {
      board = parseBoard(new URLSearchParams(window.location.search).get('board'));
    }
    setGame(start(board ?? newBoard(Math.random), ''));
  }, []);

  // The stamp, once, when the card goes up.
  useEffect(() => {
    if (game?.phase === 'won') unlockDiscovery('terabyte');
  }, [game?.phase]);

  // Remember the best run as it happens, so a closed tab still counts.
  useEffect(() => {
    if (!game) return;
    const tile = maxTile(game.board.tiles);
    if (game.score > best.score || (game.score === best.score && tile > best.tile)) {
      setBest({ score: game.score, tile, moves: game.moves });
    }
  }, [game, best, setBest]);

  const move = useCallback((dir: Dir) => {
    setGame((g) => {
      if (!g || g.phase !== 'playing') return g;
      const s = shift(g.board, dir);
      if (!s.moved) return { ...g, say: `Nothing moves ${dir}` };
      const board = spawn(s.board, Math.random);
      const score = g.score + sum(s.merges);
      const hitTb = !g.reached && maxTile(board.tiles) >= TB;
      const stuck = !canMove(board.tiles);
      return {
        ...g,
        board,
        score,
        moves: g.moves + 1,
        phase: hitTb ? 'won' : stuck ? 'over' : 'playing',
        reached: g.reached || hitTb,
        undo: g.undoLeft ? { board: g.board, score: g.score, moves: g.moves } : null,
        say: announce(dir, s.merges, score),
      };
    });
  }, []);

  const undo = useCallback(() => {
    setGame((g) => {
      if (!g || !g.undo || !g.undoLeft || g.phase === 'won') return g;
      const { board, score, moves } = g.undo;
      return { ...g, board: plain(board), score, moves, phase: 'playing', undo: null, undoLeft: false, say: 'Undid the last move' };
    });
    boardRef.current?.focus();
  }, []);

  const startOver = () => {
    setGame(start(newBoard(Math.random), 'New board, two tiles'));
    boardRef.current?.focus();
  };

  const keepGoing = () => {
    setGame((g) => (g ? { ...g, phase: canMove(g.board.tiles) ? 'playing' : 'over', say: 'Board open again' } : g));
    boardRef.current?.focus();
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
  const ready = game !== null;
  const canUndo = ready && game.undo !== null && game.undoLeft && phase !== 'won';
  const share = shareLine(score, moves, top);

  return (
    <div className={styles.wrap}>
      <div
        ref={boardRef}
        className={[shared.board, styles.board, reduced ? styles.still : '', phase === 'over' ? styles.over : ''].join(' ')}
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
          <span className={shared.barValue}>{fmtSize(score)}</span>
        </li>
        <li>
          <span className={shared.barLabel}>Moves</span>
          <span className={shared.barValue}>{moves}</span>
        </li>
        <li>
          <span className={shared.barLabel}>Biggest tile</span>
          <span className={`${shared.barValue} ${top >= TB ? shared.barValueLive : ''}`}>{ready ? fmtTile(top) : ''}</span>
        </li>
        {best.score > 0 ? (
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

      {phase === 'won' ? (
        <div className={`${shared.result} ${styles.late}`} role="status">
          <h2 className={shared.resultTitle}>1 TB. The cloud bill has noticed.</h2>
          <p className={shared.resultBody}>
            {quip(top)} {fmtSize(score)} merged in {fmtMoves(moves)}, and the board still has room.
          </p>
          <div className={shared.btnRow}>
            <button type="button" className={shared.btnPrimary} onClick={keepGoing}>
              Keep going
            </button>
            <button type="button" className={shared.btn} onClick={startOver}>
              Start over
            </button>
            <ShareButton text={share} title="Bytes" />
          </div>
        </div>
      ) : null}

      {phase === 'over' ? (
        <div className={shared.result} role="status">
          <h2 className={shared.resultTitle}>No room left. This is how every disk ends.</h2>
          <p className={shared.resultBody}>{quip(top)}</p>
          <p className={shared.resultMono}>
            {blocks(top)} {fmtTile(top)}
            {'\n'}
            {fmtSize(score)} merged in {fmtMoves(moves)}, best tile {fmtTile(top)}
          </p>
          <div className={shared.btnRow}>
            <button type="button" className={shared.btnPrimary} onClick={startOver}>
              Start over
            </button>
            {canUndo ? (
              <button type="button" className={shared.btn} onClick={undo}>
                Undo last move
              </button>
            ) : null}
            <ShareButton text={share} title="Bytes" />
          </div>
        </div>
      ) : null}

      {phase === 'playing' ? (
        <div className={`${shared.btnRow} ${styles.controls}`}>
          <button type="button" className={shared.btn} onClick={undo} disabled={!canUndo}>
            Undo
            <kbd className={`${shared.kbd} ${styles.key}`}>u</kbd>
          </button>
          <button type="button" className={shared.btn} onClick={startOver} disabled={!ready}>
            Start over
          </button>
        </div>
      ) : null}
    </div>
  );
}
