'use client';

// The floor plan you can walk. A hall down the left, a corridor for every
// row of rooms, a door on each room, and you as a dot. Arrow keys or WASD
// walk (once the plan has focus), a tap on a room walks there, standing at
// a door and pressing Enter goes in through the page transition. The view
// follows you. Where you stood is kept for the session, so coming back out
// of a room puts you by its door. The lists under the plan remain the
// accessible way around; this is the one for wandering.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useNavigate } from '@/components/Site/transitions';
import type { Wing } from './rooms';
import { BODY, COLS, colsFor, doorAt, layoutPlan, routeTo, walkable, type RoomBox } from './plan';
import styles from './map.module.css';

const SPEED = 2.4;
const VIEW_H = 440;
const VIEW_H_SMALL = 360;
const POS_KEY = 'site:walk';

type Keys = { up: boolean; down: boolean; left: boolean; right: boolean };

function readPos(): { x: number; y: number } | null {
  try {
    const raw = window.sessionStorage.getItem(POS_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    return typeof p?.x === 'number' && typeof p?.y === 'number' ? p : null;
  } catch {
    return null;
  }
}

function writePos(p: { x: number; y: number }) {
  try {
    window.sessionStorage.setItem(POS_KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

export default function Walk({
  wings,
  visited,
  here,
  ready,
}: {
  wings: Wing[];
  visited: string[];
  here: string;
  ready: boolean;
}) {
  // Rooms per row follow the width, so the plan fills the column on a wide
  // screen and still reads on a phone.
  const [cols, setCols] = useState(COLS);
  const plan = useMemo(() => layoutPlan(wings, cols), [wings, cols]);
  const navigate = useNavigate();
  const router = useRouter();
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const meRef = useRef<SVGGElement>(null);
  const [atDoor, setAtDoor] = useState<RoomBox | null>(null);
  const [walkingTo, setWalkingTo] = useState<RoomBox | null>(null);
  const [focused, setFocused] = useState(false);
  const [viewH, setViewH] = useState(VIEW_H);
  const state = useRef({
    x: plan.entrance.x,
    y: plan.entrance.y,
    vx: 0,
    vy: 0,
    cx: 0,
    cy: 0,
    vw: 600,
    keys: { up: false, down: false, left: false, right: false } as Keys,
    route: [] as { x: number; y: number }[],
    raf: 0,
    door: null as RoomBox | null,
    reduced: false,
  });

  const go = useCallback(
    (room: RoomBox) => {
      writePos({ x: state.current.x, y: state.current.y });
      if (navigate) navigate(room.path);
      else router.push(room.path);
    },
    [navigate, router],
  );

  useEffect(() => {
    const wrap = wrapRef.current;
    const svg = svgRef.current;
    const me = meRef.current;
    if (!wrap || !svg || !me) return;
    const st = state.current;
    st.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Start where you last stood, or at the entrance.
    const saved = readPos();
    if (saved && walkable(plan, saved.x, saved.y)) {
      st.x = saved.x;
      st.y = saved.y;
    }

    const size = () => {
      st.vw = wrap.clientWidth;
      setViewH(wrap.clientWidth < 560 ? VIEW_H_SMALL : VIEW_H);
      setCols(colsFor(wrap.clientWidth));
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(wrap);

    const vh = () => (wrap.clientWidth < 560 ? VIEW_H_SMALL : VIEW_H);
    const camera = (snap: boolean) => {
      const tx = Math.max(0, Math.min(plan.w - st.vw, st.x - st.vw / 2));
      const ty = Math.max(0, Math.min(plan.h - vh(), st.y - vh() / 2));
      if (snap || st.reduced) {
        st.cx = tx;
        st.cy = ty;
      } else {
        st.cx += (tx - st.cx) * 0.14;
        st.cy += (ty - st.cy) * 0.14;
      }
      svg.setAttribute('viewBox', `${st.cx.toFixed(1)} ${st.cy.toFixed(1)} ${st.vw} ${vh()}`);
    };
    const place = () => {
      me.setAttribute('transform', `translate(${st.x.toFixed(1)} ${st.y.toFixed(1)})`);
      const d = doorAt(plan, st.x, st.y);
      if (d !== st.door) {
        st.door = d;
        setAtDoor(d);
      }
    };
    camera(true);
    place();

    let last = performance.now();
    let stuck = 0;
    const frame = (now: number) => {
      st.raf = 0;
      const dt = Math.min(2.5, (now - last) / 16.67);
      last = now;
      const px = st.x;
      const py = st.y;
      let wx = 0;
      let wy = 0;
      if (st.route.length) {
        const t = st.route[0];
        const dx = t.x - st.x;
        const dy = t.y - st.y;
        const dist = Math.hypot(dx, dy);
        if (dist < SPEED * dt + 0.5) {
          st.x = t.x;
          st.y = t.y;
          st.route.shift();
          if (!st.route.length) setWalkingTo(null);
        } else {
          wx = dx / dist;
          wy = dy / dist;
        }
      } else {
        wx = (st.keys.right ? 1 : 0) - (st.keys.left ? 1 : 0);
        wy = (st.keys.down ? 1 : 0) - (st.keys.up ? 1 : 0);
        const n = Math.hypot(wx, wy) || 1;
        wx /= n;
        wy /= n;
      }
      st.vx += (wx * SPEED - st.vx) * 0.35;
      st.vy += (wy * SPEED - st.vy) * 0.35;
      // Walls: try each axis on its own, so sliding along a wall works.
      const nx = st.x + st.vx * dt;
      if (walkable(plan, nx, st.y)) st.x = nx;
      else st.vx = 0;
      const ny = st.y + st.vy * dt;
      if (walkable(plan, st.x, ny)) st.y = ny;
      else st.vy = 0;
      // A route that makes no progress (a wall it cannot pass) is dropped,
      // so the loop never spins against a wall.
      if (st.route.length) {
        stuck = Math.abs(st.x - px) < 0.01 && Math.abs(st.y - py) < 0.01 ? stuck + 1 : 0;
        if (stuck > 30) {
          st.route = [];
          stuck = 0;
          setWalkingTo(null);
        }
      }
      place();
      camera(false);
      const moving = Math.abs(st.vx) > 0.05 || Math.abs(st.vy) > 0.05 || st.route.length > 0 || wx !== 0 || wy !== 0;
      const settling = Math.abs(st.cx - Math.max(0, Math.min(plan.w - st.vw, st.x - st.vw / 2))) > 0.5;
      if (moving || settling) st.raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (!st.raf) {
        last = performance.now();
        st.raf = requestAnimationFrame(frame);
      }
    };

    const keyOf = (e: KeyboardEvent): keyof Keys | null => {
      switch (e.key) {
        case 'ArrowUp':
        case 'w':
        case 'k':
          return 'up';
        case 'ArrowDown':
        case 's':
        case 'j':
          return 'down';
        case 'ArrowLeft':
        case 'a':
        case 'h':
          return 'left';
        case 'ArrowRight':
        case 'd':
        case 'l':
          return 'right';
        default:
          return null;
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && st.door) {
        e.preventDefault();
        go(st.door);
        return;
      }
      const k = keyOf(e);
      if (!k) return;
      e.preventDefault();
      st.route = [];
      setWalkingTo(null);
      st.keys[k] = true;
      kick();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = keyOf(e);
      if (!k) return;
      st.keys[k] = false;
    };
    wrap.addEventListener('keydown', onKeyDown);
    wrap.addEventListener('keyup', onKeyUp);

    // The d-pad for thumbs: hold to walk.
    const pads = Array.from(wrap.querySelectorAll<HTMLButtonElement>('[data-pad]'));
    const padDown = (e: Event) => {
      const k = (e.currentTarget as HTMLElement).dataset.pad as keyof Keys;
      st.route = [];
      setWalkingTo(null);
      st.keys[k] = true;
      kick();
    };
    const padUp = (e: Event) => {
      const k = (e.currentTarget as HTMLElement).dataset.pad as keyof Keys;
      st.keys[k] = false;
    };
    pads.forEach((p) => {
      p.addEventListener('pointerdown', padDown);
      p.addEventListener('pointerup', padUp);
      p.addEventListener('pointercancel', padUp);
      p.addEventListener('pointerleave', padUp);
    });

    // Walk to a room on request (a tap on it).
    const onWalk = (e: Event) => {
      const room = (e as CustomEvent<RoomBox>).detail;
      st.route = routeTo(plan, { x: st.x, y: st.y }, room);
      setWalkingTo(room);
      kick();
    };
    wrap.addEventListener('sb:walk', onWalk);

    return () => {
      ro.disconnect();
      wrap.removeEventListener('keydown', onKeyDown);
      wrap.removeEventListener('keyup', onKeyUp);
      wrap.removeEventListener('sb:walk', onWalk);
      pads.forEach((p) => {
        p.removeEventListener('pointerdown', padDown);
        p.removeEventListener('pointerup', padUp);
        p.removeEventListener('pointercancel', padUp);
        p.removeEventListener('pointerleave', padUp);
      });
      if (st.raf) cancelAnimationFrame(st.raf);
      st.raf = 0;
      writePos({ x: st.x, y: st.y });
    };
  }, [plan, go]);

  const tapRoom = (room: RoomBox) => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    if (atDoor && atDoor.path === room.path) {
      go(room);
      return;
    }
    wrap.focus({ preventScroll: true });
    wrap.dispatchEvent(new CustomEvent('sb:walk', { detail: room }));
  };

  const seen = new Set(visited);
  const status = !ready
    ? ' '
    : atDoor
      ? `By the door to ${atDoor.title}. Press Enter, or tap the room again, to go in.`
      : walkingTo
        ? `Walking to ${walkingTo.title}.`
        : focused
          ? 'Arrow keys walk. Walk up to a door and press Enter.'
          : 'Click the plan and use the arrow keys, or tap a room to walk there.';

  return (
    <div className={styles.walkWrap}>
      <div
        ref={wrapRef}
        className={styles.walk}
        tabIndex={0}
        role="application"
        aria-label="A floor plan you can walk through with the arrow keys"
        aria-describedby="walk-status"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        data-focused={focused ? '' : undefined}
      >
        <svg ref={svgRef} className={styles.walkSvg} viewBox={`0 0 ${plan.w} ${viewH}`} aria-hidden>
          <rect x="0" y="0" width={plan.w} height={plan.h} className={styles.ground} />
          <rect x={plan.hall.x} y={plan.hall.y} width={plan.hall.w} height={plan.hall.h} className={styles.floor} />
          {plan.corridors.map((c, i) => (
            <rect key={i} x={c.x} y={c.y} width={c.w} height={c.h} className={styles.floor} />
          ))}
          {plan.labels.map((l) => (
            <text key={l.text} x={l.x} y={l.y} className={styles.wingLabel}>
              {l.text}
            </text>
          ))}
          {plan.rooms.map((r) => {
            const isHere = r.path === here;
            const got = seen.has(r.path);
            const at = atDoor?.path === r.path;
            return (
              <g
                key={r.path}
                className={styles.roomBox}
                data-visited={got ? '' : undefined}
                data-here={isHere ? '' : undefined}
                data-at={at ? '' : undefined}
                onClick={() => tapRoom(r)}
              >
                <rect x={r.x} y={r.y} width={r.w} height={r.h} rx="2" className={styles.roomRect} />
                <text x={r.x + 9} y={r.y + 21} className={styles.roomName}>
                  {clip(r.title, 17)}
                </text>
                <text x={r.x + 9} y={r.y + 38} className={styles.roomPathText}>
                  {clip(r.path, 19)}
                </text>
                <rect x={r.door.x - 9} y={r.door.y - 1.5} width="18" height="3" rx="1" className={styles.door} />
              </g>
            );
          })}
          <g ref={meRef} className={styles.me}>
            <circle r={BODY + 2} className={styles.meRing} />
            <circle r="3" className={styles.meDot} />
          </g>
        </svg>
        <div className={styles.pad} aria-hidden>
          <button type="button" data-pad="up" className={styles.padBtn} tabIndex={-1}>
            ↑
          </button>
          <button type="button" data-pad="left" className={styles.padBtn} tabIndex={-1}>
            ←
          </button>
          <button type="button" data-pad="down" className={styles.padBtn} tabIndex={-1}>
            ↓
          </button>
          <button type="button" data-pad="right" className={styles.padBtn} tabIndex={-1}>
            →
          </button>
        </div>
      </div>
      <p id="walk-status" className={styles.walkStatus} aria-live="polite">
        {status}
        {atDoor ? (
          <>
            {' '}
            <button type="button" className={styles.walkGo} onClick={() => go(atDoor)}>
              Go in
            </button>
          </>
        ) : null}
      </p>
    </div>
  );
}

function clip(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

