'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent, RefObject } from 'react';
import { challengeUrl, dailySeed, dayLabel, readStore, writeStore } from '@/components/Play/lib';
import { useReducedMotion } from '@/components/Play/hooks';
import ShareButton from '@/components/Play/ShareButton';
import Keys from '@/components/Play/Keys';
import { unlockDiscovery } from '@/lib/discoveries';
import shared from '@/components/Play/play.module.css';
import styles from './game.module.css';
import {
  DAILY_LEVEL,
  HINT_MS,
  SNAP,
  bestKey,
  challengeBanner,
  challengeText,
  clampUnit,
  dist,
  fmtClock,
  fullCrossings,
  graphStats,
  hintPort,
  lerp,
  levelKey,
  makeRack,
  nextCrossedPort,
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
// The hint ring, a little wider than the port it sits on.
const RING = PORT + 10;
// How long the ports take to slide to the arrangement and back.
const REVEAL_MS = 700;

const KEYS = [
  { keys: ['Tab'], does: 'next port' },
  { keys: ['n'], does: 'next crossed port' },
  { keys: ['←', '→', '↑', '↓'], does: 'move' },
  { keys: ['Shift'], does: 'bigger steps' },
  { keys: ['h'], does: 'hint' },
];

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

// Keys typed into a field belong to the field.
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

// A generating line through two of its ports, stretched past the frame on
// both ends (the board clips it), in px.
function runLine(a: Pt, b: Pt, w: number, h: number): { x1: number; y1: number; x2: number; y2: number } {
  const ax = a.x * w;
  const ay = a.y * h;
  const bx = b.x * w;
  const by = b.y * h;
  const len = Math.hypot(bx - ax, by - ay) || 1;
  const ux = (bx - ax) / len;
  const uy = (by - ay) / len;
  const reach = w + h;
  return { x1: ax - ux * reach, y1: ay - uy * reach, x2: bx + ux * reach, y2: by + uy * reach };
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
  // The port just let go, settling back from the lifted size.
  const [dropped, setDropped] = useState<number | null>(null);
  // How far the hint's lead line has drawn from the port to its spot, 0 to 1.
  const [lead, setLead] = useState(1);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const [solvedMs, setSolvedMs] = useState<number | null>(null);
  const [best, setBest] = useState<{ ms: number; isNew: boolean } | null>(null);
  const [announce, setAnnounce] = useState('');
  // The port a hint points at, and how many hints this round has had.
  const [hint, setHint] = useState<number | null>(null);
  const [hints, setHints] = useState(0);
  // "Show the arrangement": `blend` slides the ports from the player's
  // layout (0) to the generating arrangement (1).
  const [reveal, setReveal] = useState(false);
  const [blend, setBlend] = useState(0);
  // Progress: the highest level solved unaided, and whether this visit came
  // in by link (then the Continue button stays out of the way).
  const [storedLevel, setStoredLevel] = useState<number | null>(null);
  const [fromLink, setFromLink] = useState(false);

  const posRef = useRef<Pt[]>([]);
  const crossRef = useRef<Crossings>({ pairs: new Set(), perEdge: [] });
  const dragRef = useRef<Drag | null>(null);
  const rafRef = useRef(0);
  const startRef = useRef<number | null>(null);
  const lastKeyRef = useRef<{ id: number; t: number } | null>(null);
  const hintRef = useRef<number | null>(null);
  const hintsRef = useRef(0);
  const blendRef = useRef(0);
  // When each cable last stopped crossing anything, so it can fade from
  // signal back to ink instead of snapping. A new crossing still snaps.
  const clearedRef = useRef<number[]>([]);

  const solved = solvedMs !== null;
  const today = useMemo(() => dayLabel(), []);
  const stats = useMemo(() => (rack ? graphStats(rack) : null), [rack]);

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
    hintRef.current = null;
    hintsRef.current = 0;
    blendRef.current = 0;
    clearedRef.current = [];
    setRound(r);
    setPos(p);
    setPerEdge(c.perEdge.slice());
    setCrossings(c.pairs.size);
    setMoves(0);
    setDragId(null);
    setDropped(null);
    setStartedAt(null);
    setSolvedMs(null);
    setBest(null);
    setAnnounce('');
    setHint(null);
    setHints(0);
    setReveal(false);
    setBlend(0);
  }, []);

  useEffect(() => {
    const linked = roundFromLocation();
    setFromLink(linked !== null);
    setStoredLevel(readStore<number | null>(levelKey(), null));
    start(linked ?? dailyRound());
  }, [start]);

  // Clock: ticks while a round is running.
  useEffect(() => {
    if (startedAt === null || solved) return;
    const id = window.setInterval(() => setTick(performance.now()), 250);
    return () => window.clearInterval(id);
  }, [startedAt, solved]);

  // Every hint is ten seconds on the clock.
  const elapsed = solvedMs ?? (startedAt === null ? 0 : Math.max(0, tick - startedAt) + hints * HINT_MS);

  const ensureStarted = useCallback(() => {
    if (startRef.current !== null) return;
    const now = performance.now();
    startRef.current = now;
    setStartedAt(now);
    setTick(now);
  }, []);

  // Note which cables went from crossing to clear in this update.
  const markCleared = useCallback((before: number[], after: number[]) => {
    const now = performance.now();
    for (let i = 0; i < after.length; i++) {
      if (before[i] > 0 && after[i] === 0) clearedRef.current[i] = now;
    }
  }, []);

  const finish = useCallback((r: Round) => {
    const used = hintsRef.current;
    const ms = Math.max(0, performance.now() - (startRef.current ?? performance.now())) + used * HINT_MS;
    setSolvedMs(ms);
    hintRef.current = null;
    setHint(null);
    unlockDiscovery('untangled');
    if (r.challenge !== null && verdict(ms, r.challenge) === 'win') unlockDiscovery('beat-it');
    const key = bestKey(r.level);
    const prev = readStore<number | null>(key, null);
    if (used > 0) {
      // A hinted solve is shown against the best but never recorded as one.
      setBest(prev === null ? null : { ms: prev, isNew: false });
    } else if (prev === null || ms < prev) {
      writeStore(key, ms);
      setBest({ ms, isNew: true });
    } else {
      setBest({ ms: prev, isNew: false });
    }
    if (used === 0 && !r.daily) {
      const top = readStore<number | null>(levelKey(), null);
      if (top === null || r.level > top) {
        writeStore(levelKey(), r.level);
        setStoredLevel(r.level);
      }
    }
    setAnnounce('Untangled');
  }, []);

  const commitFull = useCallback(
    (r: Round, rk: Rack, movedId: number, countMove: boolean) => {
      // A hinted port let go within a step of its spot settles onto it.
      const h = hintRef.current;
      if (h !== null && h === movedId && dist(posRef.current[h], rk.solution[h]) <= SNAP) {
        const next = posRef.current.slice();
        next[h] = rk.solution[h];
        posRef.current = next;
        hintRef.current = null;
        setHint(null);
      }
      const c = fullCrossings(posRef.current, rk.edges);
      markCleared(crossRef.current.perEdge, c.perEdge);
      crossRef.current = c;
      setPos(posRef.current);
      setPerEdge(c.perEdge.slice());
      setCrossings(c.pairs.size);
      if (countMove) setMoves((m) => m + 1);
      if (c.pairs.size === 0) finish(r);
      else setAnnounce(`${c.pairs.size} crossing${c.pairs.size === 1 ? '' : 's'} left`);
    },
    [finish, markCleared],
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
    const before = crossRef.current.perEdge.slice();
    updateCrossings(crossRef.current, next, rack.edges, rack.incident[d.id]);
    markCleared(before, crossRef.current.perEdge);
    setPos(next);
    setPerEdge(crossRef.current.perEdge.slice());
    setCrossings(crossRef.current.pairs.size);
  }, [rack, markCleared]);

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
    setDropped(null);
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
    setDropped(d.id);
    commitFull(round, rack, d.id, d.moved);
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
    commitFull(round, rack, id, newMove);
  };

  const focusPort = useCallback((id: number) => {
    svgRef.current?.querySelector<SVGGElement>(`[data-port="${id}"]`)?.focus();
  }, []);

  // A hint: ring the port in the most crossings, mark where the arrangement
  // puts it, charge ten seconds, and hand it the focus so the arrows move it.
  const giveHint = useCallback(() => {
    if (!round || !rack || solved) return;
    const id = hintPort(rack, posRef.current, crossRef.current.perEdge);
    if (id === null) return;
    ensureStarted();
    hintRef.current = id;
    hintsRef.current += 1;
    setHint(id);
    setHints(hintsRef.current);
    setTick(performance.now());
    setAnnounce(`Hint: port ${id + 1} is in the most crossings. Its spot is marked. Ten seconds added.`);
    focusPort(id);
  }, [round, rack, solved, ensureStarted, focusPort]);

  // `n`: the next port with a crossing, in port order from the focused one.
  const focusNextCrossed = useCallback(() => {
    if (!rack || solved) return;
    const active = document.activeElement;
    const raw = active instanceof Element ? active.getAttribute('data-port') : null;
    const from = raw === null ? null : Number(raw);
    const id = nextCrossedPort(rack, crossRef.current.perEdge, from);
    if (id !== null) focusPort(id);
  }, [rack, solved, focusPort]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTyping(e.target)) return;
      if (e.key === 'n') focusNextCrossed();
      else if (e.key === 'h') giveHint();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusNextCrossed, giveHint]);

  // Slide between the player's layout and the arrangement. Under reduced
  // motion it is a jump.
  useEffect(() => {
    const target = reveal ? 1 : 0;
    const from = blendRef.current;
    if (from === target) return;
    if (reduced) {
      blendRef.current = target;
      setBlend(target);
      return;
    }
    const t0 = performance.now();
    let id = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / REVEAL_MS);
      const eased = 1 - (1 - t) ** 3;
      const b = from + (target - from) * eased;
      blendRef.current = b;
      setBlend(b);
      if (t < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [reveal, reduced]);

  // A new hint: its lead line draws from the port to the spot over 240 ms.
  // Under reduced motion it is simply there.
  useEffect(() => {
    if (hint === null) return;
    if (reduced) {
      setLead(1);
      return;
    }
    setLead(0);
    const t0 = performance.now();
    let id = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / 240);
      setLead(1 - (1 - t) ** 3);
      if (t < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [hint, reduced]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Next level, Continue, Scramble and Replay today's all leave challenge mode.
  const nextLevel = () => {
    if (!round) return;
    const seed = random32();
    start({ level: round.level + 1, seed, daily: false, shuffleSeed: seed, challenge: null });
  };
  const continueLevel = () => {
    if (storedLevel === null) return;
    const seed = random32();
    start({ level: storedLevel + 1, seed, daily: false, shuffleSeed: seed, challenge: null });
  };
  const replayDaily = () => start(dailyRound());
  const reshuffle = () => {
    if (!round) return;
    start({ ...round, shuffleSeed: random32(), challenge: null });
  };

  const ids = useMemo(() => (rack ? Array.from({ length: rack.n }, (_, i) => i) : []), [rack]);

  const { w, h } = size;
  const ready = rack !== null && round !== null && w > 0 && pos.length === rack.n;

  // What is drawn: the player's layout, or part way to the arrangement.
  const shown = useMemo(
    () => (rack && blend > 0 && pos.length === rack.n ? pos.map((p, i) => lerp(p, rack.solution[i], blend)) : pos),
    [pos, rack, blend],
  );

  const boardClass = [
    shared.board,
    styles.board,
    dragId !== null ? styles.dragging : '',
    solved ? styles.solved : '',
    solved && !reduced ? styles.settled : '',
  ]
    .filter(Boolean)
    .join(' ');

  const caption = round
    ? round.daily
      ? `Today's rack, ${today}. Everyone gets this one.`
      : round.challenge !== null
        ? `Level ${round.level}, the rack someone sent you.`
        : `Level ${round.level}, a random rack.`
    : ' ';

  const share =
    round && solvedMs !== null
      ? resultText({ level: round.level, daily: round.daily, date: today, ms: solvedMs, moves, hints })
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

  const hinted = hint !== null && !solved && hint < shown.length;
  // A cable that stopped crossing within the last quarter second fades back
  // to ink; its class carries the transition, so a fresh crossing still snaps.
  const renderedAt = performance.now();
  const clearing = (i: number) => perEdge[i] === 0 && renderedAt - (clearedRef.current[i] ?? -Infinity) < 250;
  const leadEnd = hinted && hint !== null && rack ? lerp(shown[hint], rack.solution[hint], lead) : null;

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
        data-hint={hinted ? hint : undefined}
        data-hints={hints}
        data-reveal={reveal ? 'true' : 'false'}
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
            {blend > 0 ? (
              // The straight runs the rack was cut from, fading in behind
              // the cables as the ports slide home.
              <g aria-hidden="true" className={styles.runs} style={{ opacity: blend }}>
                {rack.runs.map((run, i) => {
                  if (run.length < 2) return null;
                  const l = runLine(rack.solution[run[0]], rack.solution[run[run.length - 1]], w, h);
                  return <line key={i} className={styles.run} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} />;
                })}
              </g>
            ) : null}
            <g aria-hidden="true">
              {rack.edges.map((e, i) => (
                <line
                  key={i}
                  className={[
                    styles.cable,
                    perEdge[i] > 0 ? styles.cableCross : '',
                    clearing(i) ? styles.cableClearing : '',
                    dragId !== null && (e.a === dragId || e.b === dragId) ? styles.cableHeld : '',
                  ].join(' ')}
                  x1={shown[e.a].x * w}
                  y1={shown[e.a].y * h}
                  x2={shown[e.b].x * w}
                  y2={shown[e.b].y * h}
                />
              ))}
            </g>
            {hinted && hint !== null && leadEnd ? (
              // Where the hinted port goes: a ghost square at its spot in
              // the arrangement, with a dashed lead from the port. Keyed on
              // the port so a new hint fades and draws again.
              <g aria-hidden="true" className={styles.hintLayer} key={`hint-${hint}`}>
                <line
                  className={styles.hintLead}
                  x1={shown[hint].x * w}
                  y1={shown[hint].y * h}
                  x2={leadEnd.x * w}
                  y2={leadEnd.y * h}
                />
                <rect
                  className={styles.hintGhost}
                  data-ghost={hint}
                  x={rack.solution[hint].x * w - PORT / 2}
                  y={rack.solution[hint].y * h - PORT / 2}
                  width={PORT}
                  height={PORT}
                  rx={1}
                />
              </g>
            ) : null}
            {ids.map((id) => {
              const p = shown[id];
              return (
                <g
                  key={id}
                  className={`${styles.portG} ${dragId === id ? styles.ghost : ''}`}
                  transform={`translate(${p.x * w} ${p.y * h})`}
                  tabIndex={0}
                  role="button"
                  aria-label={`port ${id + 1} of ${rack.n}${hinted && hint === id ? ', hinted' : ''}`}
                  data-port={id}
                  onPointerDown={(e) => onPointerDown(e, id)}
                  onKeyDown={(e) => onKeyDown(e, id)}
                >
                  <rect className={styles.hit} x={-HIT / 2} y={-HIT / 2} width={HIT} height={HIT} />
                  <rect
                    className={`${styles.port} ${dropped === id ? styles.portDrop : ''}`}
                    x={-PORT / 2}
                    y={-PORT / 2}
                    width={PORT}
                    height={PORT}
                    rx={1}
                    onAnimationEnd={dropped === id ? () => setDropped(null) : undefined}
                  />
                </g>
              );
            })}
            {hinted && hint !== null ? (
              <g
                aria-hidden="true"
                className={styles.hintLayer}
                transform={`translate(${shown[hint].x * w} ${shown[hint].y * h})`}
              >
                <rect
                  className={`${styles.hintRing} ${reduced ? '' : styles.hintPulse}`}
                  x={-RING / 2}
                  y={-RING / 2}
                  width={RING}
                  height={RING}
                  rx={2}
                />
              </g>
            ) : null}
            {dragId !== null ? (
              // The port in hand, drawn last so it sits on top of the others.
              // A copy rather than a reorder: moving the real node would drop
              // its focus. Pointer events pass through it.
              <g
                className={styles.overlay}
                transform={`translate(${shown[dragId].x * w} ${shown[dragId].y * h})`}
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
          <span className={shared.barValue}>{round ? round.level : ' '}</span>
        </li>
        <li>
          <span className={shared.barLabel}>ports</span>
          <span className={shared.barValue}>{rack ? rack.n : ' '}</span>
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
        {hints > 0 ? (
          <li>
            <span className={shared.barLabel}>hints</span>
            <span className={shared.barValue}>{hints}</span>
          </li>
        ) : null}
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
        {round && round.daily && !fromLink && storedLevel !== null ? (
          <button type="button" className={shared.btn} onClick={continueLevel}>
            Continue at level {storedLevel + 1}
          </button>
        ) : null}
        {solved ? (
          <button type="button" className={shared.btn} aria-pressed={reveal} onClick={() => setReveal((r) => !r)}>
            {reveal ? 'Your layout' : 'Show the arrangement'}
          </button>
        ) : (
          <button type="button" className={shared.btn} onClick={giveHint} disabled={!round}>
            Hint
          </button>
        )}
      </div>
      <Keys items={KEYS} />
      {reveal && rack ? (
        <p className={styles.story}>
          This rack was {rack.lines} straight cable runs laid across each other. Every port is where two runs cross,
          and every cable is a piece of a run. That is how the puzzle is made (the Planarity method), and why it is
          always solvable.
        </p>
      ) : null}

      {solved && round && solvedMs !== null ? (
        <section className={shared.result} aria-label="Result">
          <h2 className={shared.resultTitle}>
            Untangled in {fmtClock(solvedMs)} with {moves} move{moves === 1 ? '' : 's'}
            {hints > 0 ? ` and ${hints} hint${hints === 1 ? '' : 's'}` : ''}
          </h2>
          <p className={shared.resultBody}>
            {hints > 0
              ? `${best ? `Your best for level ${round.level} is ${fmtClock(best.ms)}. ` : ''}This one had hints, so it does not count as a best.`
              : best?.isNew
                ? `That is your best for level ${round.level} so far.`
                : best
                  ? `Your best for level ${round.level} is ${fmtClock(best.ms)}.`
                  : ''}
            {round.daily ? ' The next rack is a random one, and a little bigger.' : ' The next rack is a little bigger.'}{' '}
            {quip(solvedMs, round.daily)}
          </p>
          {stats ? (
            <p className={shared.resultBody}>
              {stats.V} ports, {stats.E} cables, {stats.F} faces
              {stats.k > 1 ? `, in ${stats.k} separate bundles` : ''}.{' '}
              {stats.k === 1 ? (
                <>
                  Euler says <code className={styles.mono}>V - E + F = 2</code> for a connected planar drawing, so this
                  one has{' '}
                  <code className={styles.mono}>
                    {stats.E} - {stats.V} + 2 = {stats.F}
                  </code>{' '}
                  faces, counting the one outside.
                </>
              ) : (
                <>
                  Euler says <code className={styles.mono}>V - E + F = 1 + k</code> for a planar drawing in k bundles,
                  so this one has{' '}
                  <code className={styles.mono}>
                    {stats.E} - {stats.V} + 1 + {stats.k} = {stats.F}
                  </code>{' '}
                  faces, counting the one outside.
                </>
              )}
              {stats.maxE !== null ? (
                <>
                  {' '}
                  A planar graph with at least 3 ports has at most <code className={styles.mono}>3V - 6</code> cables,{' '}
                  <code className={styles.mono}>{stats.maxE}</code> here; this one has{' '}
                  <code className={styles.mono}>{stats.E}</code>.
                </>
              ) : null}
            </p>
          ) : null}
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
