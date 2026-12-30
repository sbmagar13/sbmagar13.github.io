'use client';

// The halftone. A photograph sampled onto a grid of ink dots, every dot
// assigned to one of the image's layers by a seeded shuffle, so the picture
// fills in evenly as layers are pulled and every browser fills it the same
// way. Dots are drawn on a canvas as one path per colour, so five thousand
// of them cost one fill. They rise in with a top to bottom sweep when a
// layer lands, step aside from the pointer, and shrink out when the image
// is run and the photograph takes over.

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { TILE_COLS, TILE_OF, TILE_ROWS } from '@/lib/image';
import styles from './me.module.css';

interface Props {
  // The small copy of the photograph, sampled for luminance.
  src: string;
  // The photograph itself, shown when `running`. Left out where nothing
  // ever runs (the peek on the home page), so it is never fetched there.
  photo?: string;
  // The photograph cut into tiles, one developed per pulled layer. The
  // small copy is enough for the peek; the page uses the full one.
  tiles?: string;
  // Every layer id, in order; dots are divided among these.
  layerIds: string[];
  // The layers pulled so far, in the order they were pulled.
  pulled: string[];
  // Show the photograph instead of the dots.
  running?: boolean;
  columns?: number;
  label: string;
  className?: string;
  // Fetch the photograph with the page instead of when it scrolls near.
  priority?: boolean;
}

const RISE_MS = 460;
const SWEEP_MS = 520;
const REPEL_RADIUS = 84;
const REPEL_PUSH = 22;

// mulberry32, so the shuffle is the same on every machine.
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function easeOutBack(p: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
}

function easeOut(p: number): number {
  return 1 - Math.pow(1 - p, 3);
}

interface Field {
  cols: number;
  rows: number;
  n: number;
  lum: Float32Array;
  group: Uint8Array;
  jitter: Float32Array;
  from: Float32Array;
  to: Float32Array;
  start: Float64Array;
  ox: Float32Array;
  oy: Float32Array;
  // Current scale, kept so a new transition starts where the last one is.
  s: Float32Array;
}

function sample(img: HTMLImageElement, cols: number, rows: number, groups: number): Field | null {
  // Two steps down, so the small canvas averages the picture instead of
  // picking one pixel per cell.
  const mid = document.createElement('canvas');
  mid.width = cols * 3;
  mid.height = rows * 3;
  const mctx = mid.getContext('2d');
  const small = document.createElement('canvas');
  small.width = cols;
  small.height = rows;
  const sctx = small.getContext('2d', { willReadFrequently: true });
  if (!mctx || !sctx) return null;
  mctx.imageSmoothingEnabled = true;
  mctx.imageSmoothingQuality = 'high';
  mctx.drawImage(img, 0, 0, mid.width, mid.height);
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(mid, 0, 0, cols, rows);
  const data = sctx.getImageData(0, 0, cols, rows).data;
  const n = cols * rows;
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const l = (0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2]) / 255;
    // A little contrast, so the face reads at a glance.
    lum[i] = Math.min(1, Math.max(0, (l - 0.5) * 1.3 + 0.5));
  }
  const order = new Uint32Array(n);
  for (let i = 0; i < n; i++) order[i] = i;
  const r = rng(5745);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    const t = order[i];
    order[i] = order[j];
    order[j] = t;
  }
  const group = new Uint8Array(n);
  for (let p = 0; p < n; p++) group[order[p]] = Math.min(groups - 1, Math.floor((p * groups) / n));
  const jitter = new Float32Array(n);
  for (let i = 0; i < n; i++) jitter[i] = r();
  return {
    cols,
    rows,
    n,
    lum,
    group,
    jitter,
    from: new Float32Array(n),
    to: new Float32Array(n),
    start: new Float64Array(n),
    ox: new Float32Array(n),
    oy: new Float32Array(n),
    s: new Float32Array(n),
  };
}

export default function Portrait({
  src,
  photo,
  tiles,
  layerIds,
  pulled,
  running = false,
  columns = 64,
  label,
  className,
  priority = false,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  // The tiles wait for the picture to be on screen, then land in the order
  // the layers were pulled; after that entrance a new tile lands alone.
  const [seen, setSeen] = useState(false);
  const [entered, setEntered] = useState(false);
  // The photograph is fetched and decoded off the main thread only once
  // there is a layer to show, so a first visit pays nothing for it until
  // the first tile is due.
  const [tileSrc, setTileSrc] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const field = useRef<Field | null>(null);
  const sync = useRef<(() => void) | null>(null);
  const state = useRef({
    width: 0,
    cell: 0,
    dpr: 1,
    ink: '#1b1a17',
    rule: '#d8d3ca',
    night: false,
    pointer: null as { x: number; y: number } | null,
    raf: 0,
    seen: false,
    entered: false,
    reduced: false,
    pulled: [] as string[],
    running: false,
  });

  // The latest props, where the frame loop can read them.
  state.current.pulled = pulled;
  state.current.running = running;

  const ids = layerIds.join(',');

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const st = state.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const groups = layerIds.length;
    let alive = true;

    st.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const readTheme = () => {
      const cs = getComputedStyle(document.documentElement);
      st.ink = cs.getPropertyValue('--ink').trim() || st.ink;
      st.rule = cs.getPropertyValue('--rule').trim() || st.rule;
      st.night = document.documentElement.getAttribute('data-theme') === 'night';
    };
    readTheme();

    const draw = () => {
      st.raf = 0;
      const f = field.current;
      if (!f || st.width === 0) return;
      const now = performance.now();
      const cell = st.cell;
      const maxR = cell * 0.58;
      const ghostR = Math.max(0.5, cell * 0.12);
      ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
      ctx.clearRect(0, 0, st.width, cell * f.rows);

      // Pointer: each dot steps aside and drifts back.
      const p = st.pointer;
      let moving = false;
      const r2 = REPEL_RADIUS * REPEL_RADIUS;
      for (let i = 0; i < f.n; i++) {
        let tx = 0;
        let ty = 0;
        if (p) {
          const x = ((i % f.cols) + 0.5) * cell;
          const y = (Math.floor(i / f.cols) + 0.5) * cell;
          const dx = x - p.x;
          const dy = y - p.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < r2 && d2 > 0.01) {
            const d = Math.sqrt(d2);
            const k = 1 - d / REPEL_RADIUS;
            const push = k * k * REPEL_PUSH;
            tx = (dx / d) * push;
            ty = (dy / d) * push;
          }
        }
        const nx = f.ox[i] + (tx - f.ox[i]) * 0.22;
        const ny = f.oy[i] + (ty - f.oy[i]) * 0.22;
        if (Math.abs(nx - f.ox[i]) > 0.02 || Math.abs(ny - f.oy[i]) > 0.02) moving = true;
        f.ox[i] = nx;
        f.oy[i] = ny;
      }

      // Ghosts: the dots still waiting, the faint screen behind the picture.
      ctx.fillStyle = st.rule;
      ctx.beginPath();
      let rising = false;
      for (let i = 0; i < f.n; i++) {
        const pr = Math.min(1, Math.max(0, (now - f.start[i]) / RISE_MS));
        if (pr < 1) rising = true;
        const e = f.to[i] > f.from[i] ? easeOutBack(pr) : easeOut(pr);
        const s = f.from[i] + (f.to[i] - f.from[i]) * e;
        f.s[i] = s;
        if (s < 0.97) {
          const x = ((i % f.cols) + 0.5) * cell + f.ox[i];
          const y = (Math.floor(i / f.cols) + 0.5) * cell + f.oy[i];
          ctx.moveTo(x + ghostR, y);
          ctx.arc(x, y, ghostR, 0, Math.PI * 2);
        }
      }
      ctx.fill();

      // Ink: pulled dots, sized by darkness on paper and by light at night.
      ctx.fillStyle = st.ink;
      ctx.beginPath();
      for (let i = 0; i < f.n; i++) {
        const s = f.s[i];
        if (s <= 0.001) continue;
        const v = st.night ? f.lum[i] : 1 - f.lum[i];
        const r = maxR * Math.pow(v, 0.9) * s;
        if (r < 0.2) continue;
        const x = ((i % f.cols) + 0.5) * cell + f.ox[i];
        const y = (Math.floor(i / f.cols) + 0.5) * cell + f.oy[i];
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      ctx.fill();

      if (rising || moving) st.raf = requestAnimationFrame(draw);
    };

    const kick = () => {
      if (!st.raf) st.raf = requestAnimationFrame(draw);
    };

    // Retarget every dot from where it is, with a sweep down the picture.
    // On the first entrance the pulled layers land one after another, in
    // the order they were pulled; after that a new layer sweeps in alone.
    const retarget = () => {
      const f = field.current;
      if (!f) return;
      const now = performance.now();
      const rank = new Map<number, number>();
      st.pulled.forEach((id, k) => {
        const g = layerIds.indexOf(id);
        if (g >= 0) rank.set(g, k);
      });
      const stagger = st.entered ? 0 : 55;
      for (let i = 0; i < f.n; i++) {
        const g = f.group[i];
        const want = !st.running && rank.has(g) ? 1 : 0;
        if (want === f.to[i]) continue;
        f.from[i] = f.s[i];
        f.to[i] = want;
        const row = Math.floor(i / f.cols) / f.rows;
        f.start[i] = st.reduced
          ? now - RISE_MS
          : now + (rank.get(g) ?? 0) * stagger + row * SWEEP_MS + f.jitter[i] * 90;
      }
      st.entered = true;
      kick();
    };
    sync.current = () => {
      if (field.current && st.seen) retarget();
    };

    const size = () => {
      const w = wrap.clientWidth;
      if (!w) return;
      st.width = w;
      st.dpr = Math.min(2, window.devicePixelRatio || 1);
      st.cell = w / columns;
      const rows = Math.round((columns * 4) / 3);
      const h = Math.round(st.cell * rows);
      canvas.width = Math.round(w * st.dpr);
      canvas.height = Math.round(h * st.dpr);
      canvas.style.height = `${h}px`;
      kick();
    };

    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (!alive) return;
      field.current = sample(img, columns, Math.round((columns * 4) / 3), groups);
      size();
      if (st.seen) retarget();
    };
    img.src = src;

    const ro = new ResizeObserver(size);
    ro.observe(wrap);

    // The entrance waits until the picture is on screen.
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          st.seen = true;
          setSeen(true);
          if (field.current) retarget();
          io.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    io.observe(wrap);

    const mo = new MutationObserver(() => {
      readTheme();
      kick();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    // The pointer also tilts the whole picture a few degrees and moves the
    // perspective origin, so the developed tiles, which sit at different
    // depths, slide against each other. Fine pointers only.
    const tilts = window.matchMedia('(hover: hover) and (pointer: fine)').matches && !st.reduced;
    const onMove = (e: PointerEvent) => {
      if (st.reduced) return;
      const r = canvas.getBoundingClientRect();
      if (tilts) {
        const fx = (e.clientX - r.left) / r.width - 0.5;
        const fy = (e.clientY - r.top) / r.height - 0.5;
        wrap.style.setProperty('--rx', `${(fx * 7).toFixed(2)}deg`);
        wrap.style.setProperty('--ry', `${(-fy * 7).toFixed(2)}deg`);
        wrap.style.setProperty('--ox', `${((fx + 0.5) * 100).toFixed(1)}%`);
        wrap.style.setProperty('--oy', `${((fy + 0.5) * 100).toFixed(1)}%`);
        wrap.dataset.tilt = '';
      }
      if (st.running) return;
      st.pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
      kick();
    };
    const onLeave = () => {
      st.pointer = null;
      if (tilts) {
        wrap.style.setProperty('--rx', '0deg');
        wrap.style.setProperty('--ry', '0deg');
        delete wrap.dataset.tilt;
      }
      kick();
    };
    canvas.addEventListener('pointermove', onMove, { passive: true });
    canvas.addEventListener('pointerdown', onMove, { passive: true });
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('pointercancel', onLeave);
    canvas.addEventListener('pointerup', onLeave);

    return () => {
      alive = false;
      sync.current = null;
      ro.disconnect();
      io.disconnect();
      mo.disconnect();
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('pointercancel', onLeave);
      canvas.removeEventListener('pointerup', onLeave);
      if (st.raf) cancelAnimationFrame(st.raf);
      st.raf = 0;
    };
    // The picture is sampled once per source and grid; layers and the run
    // state reach the loop through sync() below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, columns, ids]);

  useEffect(() => {
    sync.current?.();
  }, [pulled, running]);

  useEffect(() => {
    if (!tiles || !seen || pulled.length === 0 || tileSrc) return;
    let alive = true;
    const img = new Image();
    img.decoding = 'async';
    const done = () => {
      if (alive) setTileSrc(tiles);
    };
    img.onload = () => {
      if (typeof img.decode === 'function') img.decode().then(done, done);
      else done();
    };
    img.onerror = done;
    img.src = tiles;
    return () => {
      alive = false;
    };
  }, [tiles, seen, pulled.length, tileSrc]);

  useEffect(() => {
    if (!seen || entered) return;
    const t = window.setTimeout(() => setEntered(true), 400 + pulled.length * 110 + 900);
    return () => window.clearTimeout(t);
    // The entrance is timed from the layers present when the picture first
    // came into view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seen, entered]);

  return (
    <div
      ref={wrapRef}
      className={className ? `${styles.portrait} ${className}` : styles.portrait}
      data-running={running ? '' : undefined}
    >
      <canvas ref={canvasRef} className={styles.canvas} role="img" aria-label={label} />
      {tiles ? (
        <div
          className={styles.tiles}
          aria-hidden
          style={
            {
              '--cols': TILE_COLS,
              '--rows': TILE_ROWS,
              backgroundImage: 'none',
            } as CSSProperties
          }
        >
          {layerIds.map((id) => {
            const t = TILE_OF[id] ?? 0;
            const c = t % TILE_COLS;
            const r = Math.floor(t / TILE_COLS);
            const rank = pulled.indexOf(id);
            const on = tileSrc !== null && rank >= 0;
            return (
              <div
                key={id}
                className={styles.tile}
                data-tile={t}
                data-on={on ? '' : undefined}
                style={
                  {
                    gridColumn: c + 1,
                    gridRow: r + 1,
                    backgroundImage: tileSrc ? `url(${tileSrc})` : 'none',
                    backgroundSize: `${TILE_COLS * 100}% ${TILE_ROWS * 100}%`,
                    backgroundPosition: `${(c / (TILE_COLS - 1)) * 100}% ${(r / (TILE_ROWS - 1)) * 100}%`,
                    '--z': `${(t * 7) % 29}px`,
                    '--d': entered ? '0ms' : `${400 + Math.max(0, rank) * 110}ms`,
                  } as CSSProperties
                }
              />
            );
          })}
        </div>
      ) : null}
      {/* The photograph, under a clip that opens top to bottom on run. It is
          only in the page once every layer is in, so nothing fetches it early. */}
      {photo && pulled.length === layerIds.length ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photo}
          alt=""
          className={styles.photo}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          draggable={false}
        />
      ) : null}
    </div>
  );
}
