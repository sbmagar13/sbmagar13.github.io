'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent, RefObject } from 'react';
import { challengeUrl, dailySeed, dayLabel, readStore, writeStore } from '@/components/Play/lib';
import { useReducedMotion } from '@/components/Play/hooks';
import ShareButton from '@/components/Play/ShareButton';
import { unlockDiscovery } from '@/lib/discoveries';
import shared from '@/components/Play/play.module.css';
import styles from './game.module.css';
import {
  DAILY_LEVEL,
  bestKey,
  challengeBanner,
  challengeText,
  clampUnit,
  fmtClock,
  fullCrossings,
  makeRack,
  parseChallengeMs,
  quip,
  rackParams,
  resultText,
  scramble,
  updateCrossings,
  verdict,
  versusText,
  type Crossings,
  type Pt,
  type Rack,
} from './logic';

const SLUG = 'untangle';
// Keeps a port fully inside the frame, lifted or not.
const PAD = 12;
const HIT = 44;
const PORT = 11;

interface Round {
  level: number;
  seed: number;
  daily: boolean;
  shuffleSeed: number;
  // A challenge link's time to beat, in ms. Null when just playing.
  challenge: number | null;
}

interface Drag {
  id: number;
  pointerId: number;
  left: number;
  top: number;
  w: number;
  h: number;
  // Offset from the pointer to the port centre at pick-up, in px.
  dx: number;
  dy: number;
  // Where the pointer went down, to tell a tap from a drag.
  sx: number;
  sy: number;
  target: Pt | null;
  moved: boolean;
}

function random32(): number {
  return Math.floor(Math.random() * 0xffffffff) >>> 0;
}

function useSize<T extends HTMLElement>(): [RefObject<T | null>, { w: number; h: number }] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const r = el.getBoundingClientRect();
      setSize((s) => (s.w === r.width && s.h === r.height ? s : { w: r.width, h: r.height }));
    };
    const ro = new ResizeObserver(read);
    ro.observe(el);
    read();
    return () => ro.disconnect();
  }, []);
  return [ref, size];
}

// Reads ?level=&seed=[&shuffle=][&c=] so a specific rack can be opened
// directly: the end to end test uses it, and so do challenge links, where
// `shuffle` is the layout seed when Scramble changed it and `c` is the
// sender's time in ms. A bad `c` is ignored; the rack still opens.
function roundFromLocation(): Round | null {
  try {
    const q = new URLSearchParams(window.location.search);
    const level = Number(q.get('level'));
    const seed = Number(q.get('seed'));
    if (!Number.isInteger(level) || level < 1 || !Number.isInteger(seed)) return null;
    const shuffleRaw = q.get('shuffle');
    const shuffle = shuffleRaw === null ? seed : Number(shuffleRaw);
    if (!Number.isInteger(shuffle)) return null;
    const s = seed >>> 0;
    const sh = shuffle >>> 0;
    // Today's rack reached by link is still today's rack.
    const daily = level === DAILY_LEVEL && s === dailySeed(SLUG) && sh === s;
    return { level, seed: s, daily, shuffleSeed: sh, challenge: parseChallengeMs(q.get('c')) };
  } catch {
    return null;
  }
}

function dailyRound(): Round {
  const seed = dailySeed(SLUG);
  return { level: DAILY_LEVEL, seed, daily: true, shuffleSeed: seed, challenge: null };
}

export default function Game() {
  const reduced = useReducedMotion();
  const [boardRef, size] = useSize<HTMLDivElement>();
  const svgRef = useRef<SVGSVGElement>(null);

  const [round, setRound] = useState<Round | null>(null);
  const rack: Rack | null = useMemo(() => (round ? makeRack(round.level, round.seed) : null), [round]);

  const [pos, setPos] = useState<Pt[]>([]);
  const [perEdge, setPerEdge] = useState<number[]>([]);
  const [crossings, setCrossings] = useState(0);
  const [moves, setMoves] = useState(0);
  const [dragId, setDragId] = useState<number | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const [solvedMs, setSolvedMs] = useState<number | null>(null);
  const [best, setBest] = useState<{ ms: number; isNew: boolean } | null>(null);
  const [announce, setAnnounce] = useState('');

  const posRef = useRef<Pt[]>([]);
  const crossRef = useRef<Crossings>({ pairs: new Set(), perEdge: [] });
  const dragRef = useRef<Drag | null>(null);
  const rafRef = useRef(0);
  const startRef = useRef<number | null>(null);
  const lastKeyRef = useRef<{ id: number; t: number } | null>(null);

  const solved = solvedMs !== null;
  const today = useMemo(() => dayLabel(), []);

  // The board is laid out on the client: the daily seed depends on the
  // visitor's calendar, and a static export cannot know that.
  const start = useCallback((r: Round) => {
    const rk = makeRack(r.level, r.seed);
    const p = scramble(rk, r.shuffleSeed);
    const c = fullCrossings(p, rk.edges);
    posRef.current = p;
    crossRef.current = c;
    startRef.current = null;
    lastKeyRef.current = null;
    dragRef.current = null;
    setRound(r);
    setPos(p);
    setPerEdge(c.perEdge.slice());
    setCrossings(c.pairs.size);
    setMoves(0);
    setDragId(null);
    setStartedAt(null);
    setSolvedMs(null);
    setBest(null);
    setAnnounce('');
  }, []);

  useEffect(() => {
    start(roundFromLocation() ?? dailyRound());
  }, [start]);

  // Clock: ticks while a round is running.
  useEffect(() => {
    if (startedAt === null || solved) return;
    const id = window.setInterval(() => setTick(performance.now()), 250);
    return () => window.clearInterval(id);
  }, [startedAt, solved]);

  const elapsed = solvedMs ?? (startedAt === null ? 0 : Math.max(0, tick - startedAt));

  const ensureStarted = useCallback(() => {
    if (startRef.current !== null) return;
    const now = performance.now();
    startRef.current = now;
    setStartedAt(now);
    setTick(now);
  }, []);

  const finish = useCallback(
    (r: Round) => {
      const ms = Math.max(0, performance.now() - (startRef.current ?? performance.now()));
      setSolvedMs(ms);
      unlockDiscovery('untangled');
      if (r.challenge !== null && verdict(ms, r.challenge) === 'win') unlockDiscovery('beat-it');
      const key = bestKey(r.level);
      const prev = readStore<number | null>(key, null);
      if (prev === null || ms < prev) {
        writeStore(key, ms);
        setBest({ ms, isNew: true });
      } else {
        setBest({ ms: prev, isNew: false });
      }
      setAnnounce('Untangled');
    },
    [],
  );

  const commitFull = useCallback(
    (r: Round, rk: Rack, countMove: boolean) => {
      const c = fullCrossings(posRef.current, rk.edges);
      crossRef.current = c;
      setPos(posRef.current);
      setPerEdge(c.perEdge.slice());
      setCrossings(c.pairs.size);
      if (countMove) setMoves((m) => m + 1);
      if (c.pairs.size === 0) finish(r);
      else setAnnounce(`${c.pairs.size} crossing${c.pairs.size === 1 ? '' : 's'} left`);
    },
    [finish],
  );

  // One state update per animation frame while dragging.
  const flush = useCallback(() => {
    rafRef.current = 0;
    const d = dragRef.current;
    if (!d || !d.target || !rack) return;
    const next = posRef.current.slice();
    next[d.id] = d.target;
    d.target = null;
    posRef.current = next;
    updateCrossings(crossRef.current, next, rack.edges, rack.incident[d.id]);
    setPos(next);
    setPerEdge(crossRef.current.perEdge.slice());
    setCrossings(crossRef.current.pairs.size);
  }, [rack]);

  const onPointerDown = (e: ReactPointerEvent<SVGGElement>, id: number) => {
    if (solved || !rack || size.w === 0) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const svg = svgRef.current;
    if (!svg) return;
    const r = svg.getBoundingClientRect();
    const p = posRef.current[id];
    // Capture on the svg so the drag keeps going whatever is under the
    // pointer. No preventDefault: the browser's own mousedown default moves
    // focus to the port the pointer way, so no focus ring appears.
    svg.setPointerCapture(e.pointerId);
    dragRef.current = {
      id,
      pointerId: e.pointerId,
      left: r.left,
      top: r.top,
      w: r.width,
      h: r.height,
      dx: p.x * r.width - (e.clientX - r.left),
      dy: p.y * r.height - (e.clientY - r.top),
      sx: e.clientX,
      sy: e.clientY,
      target: null,
      moved: false,
    };
    setDragId(id);
  };

  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    // A tap is not a move: wait for a couple of pixels of travel.
    if (!d.moved) {
      if (Math.abs(e.clientX - d.sx) < 2 && Math.abs(e.clientY - d.sy) < 2) return;
      d.moved = true;
      ensureStarted();
    }
    const x = e.clientX - d.left + d.dx;
    const y = e.clientY - d.top + d.dy;
    d.target = clampUnit({ x: x / d.w, y: y / d.h }, PAD / d.w, PAD / d.h);
    if (!rafRef.current) rafRef.current = requestAnimationFrame(flush);
  };

  const onPointerUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId || !round || !rack) return;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (d.target) {
      const next = posRef.current.slice();
      next[d.id] = d.target;
      posRef.current = next;
    }
    dragRef.current = null;
    setDragId(null);
    commitFull(round, rack, d.moved);
  };

  const onKeyDown = (e: ReactKeyboardEvent<SVGGElement>, id: number) => {
    if (solved || !round || !rack || size.w === 0) return;
    const step = e.shiftKey ? 0.08 : 0.02;
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = -step;
    else if (e.key === 'ArrowDown') dy = step;
    else return;
    e.preventDefault();
    ensureStarted();
    const p = posRef.current[id];
    const next = posRef.current.slice();
    next[id] = clampUnit({ x: p.x + dx, y: p.y + dy }, PAD / size.w, PAD / size.h);
    posRef.current = next;
    // A burst of nudges on one port counts as a single move.
    const now = performance.now();
    const last = lastKeyRef.current;
    const newMove = !last || last.id !== id || now - last.t > 800;
    lastKeyRef.current = { id, t: now };
    commitFull(round, rack, newMove);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Next level, Scramble and Replay today's all leave challenge mode.
  const nextLevel = () => {
    if (!round) return;
    const seed = random32();
    start({ level: round.level + 1, seed, daily: false, shuffleSeed: seed, challenge: null });
  };
  const replayDaily = () => start(dailyRound());
  const reshuffle = () => {
    if (!round) return;
    start({ ...round, shuffleSeed: random32(), challenge: null });
  };

  const ids = useMemo(() => (rack ? Array.from({ length: rack.n }, (_, i) => i) : []), [rack]);

  const { w, h } = size;
  const ready = rack !== null && round !== null && w > 0 && pos.length === rack.n;

  const boardClass = [shared.board, styles.board, dragId !== null ? styles.dragging : '', solved ? styles.solved : '', solved && !reduced ? styles.settled : '']
    .filter(Boolean)
    .join(' ');

  const caption = round
    ? round.daily
      ? `Today's rack, ${today}. Everyone gets this one.`
      : round.challenge !== null
        ? `Level ${round.level}, the rack someone sent you.`
        : `Level ${round.level}, a random rack.`
    : ' ';

  const share =
    round && solvedMs !== null
      ? resultText({ level: round.level, daily: round.daily, date: today, ms: solvedMs, moves })
      : '';
  const challenge =
    round && solvedMs !== null
      ? challengeText({
          level: round.level,
          daily: round.daily,
          ms: solvedMs,
          url: challengeUrl(SLUG, { ...rackParams(round), c: Math.max(1, Math.round(solvedMs)) }),
        })
      : '';

  return (
    <div className={styles.wrap}>
      {round && round.challenge !== null ? (
        <div className={shared.challenge} role="note">
          <span className={shared.challengeTitle}>A challenge</span>
          <span className={shared.challengeBody}>
            {challengeBanner({ level: round.level, daily: round.daily, ms: round.challenge })}
          </span>
        </div>
      ) : null}
      <p className={styles.caption}>{caption}</p>

      <div
        ref={boardRef}
        className={boardClass}
        data-level={round?.level}
        data-seed={round?.seed}
        data-shuffle={round?.shuffleSeed}
        data-challenge={round?.challenge ?? undefined}
        data-crossings={crossings}
        data-solved={solved ? 'true' : 'false'}
      >
        {ready && rack && round ? (
          <svg
            ref={svgRef}
            className={styles.svg}
            viewBox={`0 0 ${w} ${h}`}
            width={w}
            height={h}
            role="group"
            aria-label={`Cabling board with ${rack.n} ports and ${crossings} crossing${crossings === 1 ? '' : 's'}`}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <g aria-hidden="true">
              {rack.edges.map((e, i) => (
                <line
                  key={i}
                  className={`${styles.cable} ${perEdge[i] > 0 ? styles.cableCross : ''}`}
                  x1={pos[e.a].x * w}
                  y1={pos[e.a].y * h}
                  x2={pos[e.b].x * w}
                  y2={pos[e.b].y * h}
                />
              ))}
            </g>
            {ids.map((id) => {
              const p = pos[id];
              return (
                <g
                  key={id}
                  className={`${styles.portG} ${dragId === id ? styles.ghost : ''}`}
                  transform={`translate(${p.x * w} ${p.y * h})`}
                  tabIndex={0}
                  role="button"
                  aria-label={`port ${id + 1} of ${rack.n}`}
                  data-port={id}
                  onPointerDown={(e) => onPointerDown(e, id)}
                  onKeyDown={(e) => onKeyDown(e, id)}
                >
                  <rect className={styles.hit} x={-HIT / 2} y={-HIT / 2} width={HIT} height={HIT} />
                  <rect className={styles.port} x={-PORT / 2} y={-PORT / 2} width={PORT} height={PORT} rx={1} />
                </g>
              );
            })}
            {dragId !== null ? (
              // The port in hand, drawn last so it sits on top of the others.
              // A copy rather than a reorder: moving the real node would drop
              // its focus. Pointer events pass through it.
              <g
                className={styles.overlay}
                transform={`translate(${pos[dragId].x * w} ${pos[dragId].y * h})`}
                aria-hidden="true"
              >
                <rect className={styles.port} x={-PORT / 2} y={-PORT / 2} width={PORT} height={PORT} rx={1} />
              </g>
            ) : null}
          </svg>
        ) : null}
      </div>

      <ul className={shared.bar} aria-label="Round">
        <li>
          <span className={shared.barLabel}>level</span>
          <span className={shared.barValue}>{round ? round.level : ' '}</span>
        </li>
        <li>
          <span className={shared.barLabel}>ports</span>
          <span className={shared.barValue}>{rack ? rack.n : ' '}</span>
        </li>
        <li>
          <span className={shared.barLabel}>crossings</span>
          <span className={`${shared.barValue} ${crossings > 0 ? shared.barValueLive : ''}`}>{crossings}</span>
        </li>
        <li>
          <span className={shared.barLabel}>moves</span>
          <span className={shared.barValue}>{moves}</span>
        </li>
        <li>
          <span className={shared.barLabel}>time</span>
          <span className={shared.barValue}>{fmtClock(elapsed)}</span>
        </li>
      </ul>
      <p className={shared.srOnly} aria-live="polite">
        {announce}
      </p>

      <div className={styles.row}>
        <button type="button" className={shared.btn} onClick={reshuffle} disabled={!round}>
          Scramble
        </button>
        {round && !round.daily ? (
          <button type="button" className={shared.btn} onClick={replayDaily}>
            Replay today&apos;s
          </button>
        ) : null}
      </div>

      {solved && round && solvedMs !== null ? (
        <section className={shared.result} aria-label="Result">
          <h2 className={shared.resultTitle}>
            Untangled in {fmtClock(solvedMs)} with {moves} move{moves === 1 ? '' : 's'}
          </h2>
          <p className={shared.resultBody}>
            {best?.isNew
              ? `That is your best for level ${round.level} so far.`
              : best
                ? `Your best for level ${round.level} is ${fmtClock(best.ms)}.`
                : ''}
            {round.daily ? ' The next rack is a random one, and a little bigger.' : ' The next rack is a little bigger.'}{' '}
            {quip(solvedMs, round.daily)}
          </p>
          {round.challenge !== null ? <p className={shared.versus}>{versusText(solvedMs, round.challenge)}</p> : null}
          <p className={shared.resultMono}>{share}</p>
          <div className={shared.btnRow}>
            <button type="button" className={shared.btnPrimary} onClick={nextLevel}>
              Next level
            </button>
            <ShareButton text={share} title="Untangle" />
            <ShareButton
              text={challenge}
              title="Untangle"
              label="Copy challenge link"
              onShare={() => unlockDiscovery('challenger')}
            />
          </div>
        </section>
      ) : null}
    </div>
  );
}
