// The share card for /me: the visitor's pull of sagar:latest drawn as a
// paper and ink card, 1200 by 630, painted at 2x. The left side is the pull
// log in short (the image name, the count, the digests pulled so far); the
// right side is the portrait as it stands, the halftone with only the pulled
// layers in ink and the developed tiles of the photograph laid over it.
// Pure drawing on a 2d context, no React. Sizes, tokens and the frame follow
// the game card in ../Play/card.ts, and the theme is read the same way.

import { CARD_H, CARD_SCALE, CARD_W, readTheme, type CardTheme } from '@/components/Play/card';
import { IMAGE_NAME, LAYERS, LAYER_COUNT, TILE_COLS, TILE_OF, TILE_ROWS, digestFor } from '@/lib/image';

export interface MeCardTheme extends CardTheme {
  // The second paper, for the sheet behind the halftone.
  paper2: string;
  night: boolean;
}

export interface MeCardOpts {
  // Layer ids pulled so far, in the order they were pulled.
  pulled: string[];
  theme: MeCardTheme;
  // The small copy of the photograph, sampled for the halftone, and the
  // full one, cut into tiles. Both must be loaded before drawing.
  small: HTMLImageElement;
  photo: HTMLImageElement;
}

// The page tokens, plus the second paper and which theme is on.
export function readMeTheme(): MeCardTheme {
  const base = readTheme();
  const root = document.documentElement;
  const night = root.getAttribute('data-theme') === 'night';
  const paper2 = getComputedStyle(root).getPropertyValue('--paper-2').trim() || (night ? '#222120' : '#faf9f6');
  return { ...base, paper2, night };
}

// Margins, in card units (not device pixels), the same frame as the game card.
const FRAME = 24;
const BAR = 6;
const LEFT = FRAME + BAR + 58;
const RIGHT = CARD_W - FRAME - 56;
const TOP = FRAME + 60;
const FOOT = CARD_H - FRAME - 60;

// The portrait frame, 3:4, on the right.
const PORTRAIT_W = 300;
const PORTRAIT_H = 400;
const PORTRAIT_X = RIGHT - PORTRAIT_W;
const PORTRAIT_Y = Math.round((CARD_H - PORTRAIT_H) / 2);
// The text column stops short of the portrait.
const COLUMN_W = PORTRAIT_X - 48 - LEFT;

// The halftone grid: 48 columns, 64 rows for a 3:4 picture.
const HALF_COLS = 48;
const HALF_ROWS = Math.round((HALF_COLS * 4) / 3);
const HALF_SEED = 5745;

const KICKER_PX = 22;
const KICKER_LH = 30;
const TITLE_PX = 76;
const TITLE_LH = 84;
const COUNT_PX = 32;
const COUNT_LH = 42;
const NOTE_PX = 24;
const NOTE_LH = 34;
const LIST_PX = 21;
const LIST_LH = 32;
const LIST_COL_W = 330;
const LIST_ROWS = 6;
const FOOT_PX = 22;

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

function setSans(ctx: CanvasRenderingContext2D, weight: number, px: number, theme: CardTheme) {
  ctx.font = `${weight} ${px}px ${theme.sans}`;
}

function setMono(ctx: CanvasRenderingContext2D, weight: number, px: number, theme: CardTheme) {
  ctx.font = `${weight} ${px}px ${theme.mono}`;
}

// mulberry32, the same generator and seed as the portrait on the page, so
// the dots of a layer sit where they would on a 48 column halftone there.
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

interface Field {
  lum: Float32Array;
  group: Uint8Array;
}

// Sample the small photograph the way Portrait.tsx does: two steps down so
// each cell averages the picture, luminance with a little contrast, then a
// seeded shuffle that deals every dot to one of the layers.
function sample(img: HTMLImageElement, cols: number, rows: number, groups: number): Field | null {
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
    lum[i] = Math.min(1, Math.max(0, (l - 0.5) * 1.3 + 0.5));
  }
  const order = new Uint32Array(n);
  for (let i = 0; i < n; i++) order[i] = i;
  const r = rng(HALF_SEED);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    const t = order[i];
    order[i] = order[j];
    order[j] = t;
  }
  const group = new Uint8Array(n);
  for (let p = 0; p < n; p++) group[order[p]] = Math.min(groups - 1, Math.floor((p * groups) / n));
  return { lum, group };
}

// The count line and the note under it, for the card and for the share text.
export function meCardLines(pulled: string[]): { count: string; note: string } {
  const n = pulled.length;
  if (n === 0) return { count: 'No layers yet', note: 'Every room on the site holds one layer.' };
  if (n >= LAYER_COUNT) return { count: `All ${LAYER_COUNT} layers`, note: 'The image is complete. Run it.' };
  const left = LAYER_COUNT - n;
  const note = left === 1 ? 'One more is in the rooms.' : `${cap(WORDS[left] ?? String(left))} more are in the rooms.`;
  return { count: `${n} of ${LAYER_COUNT} layers pulled`, note };
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// The portrait: the halftone with the pulled layers in ink, then the
// developed tiles of the photograph over it, each with a hairline of paper.
function drawPortrait(ctx: CanvasRenderingContext2D, opts: MeCardOpts) {
  const { theme, small, photo } = opts;
  const have = new Set(opts.pulled);
  const ids = LAYERS.map((l) => l.id);
  const x0 = PORTRAIT_X;
  const y0 = PORTRAIT_Y;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, PORTRAIT_W, PORTRAIT_H);
  ctx.clip();

  // The sheet.
  ctx.fillStyle = theme.paper2;
  ctx.fillRect(x0, y0, PORTRAIT_W, PORTRAIT_H);

  const field = sample(small, HALF_COLS, HALF_ROWS, ids.length);
  if (field) {
    const cell = PORTRAIT_W / HALF_COLS;
    const maxR = cell * 0.58;
    const ghostR = Math.max(0.5, cell * 0.12);
    const n = HALF_COLS * HALF_ROWS;
    const on = new Uint8Array(ids.length);
    ids.forEach((id, g) => {
      on[g] = have.has(id) ? 1 : 0;
    });

    // Ghosts: the dots still waiting, a faint screen in the rule colour.
    ctx.fillStyle = theme.rule;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      if (on[field.group[i]]) continue;
      const x = x0 + ((i % HALF_COLS) + 0.5) * cell;
      const y = y0 + (Math.floor(i / HALF_COLS) + 0.5) * cell;
      ctx.moveTo(x + ghostR, y);
      ctx.arc(x, y, ghostR, 0, Math.PI * 2);
    }
    ctx.fill();

    // Ink: pulled dots, sized by darkness on paper and by light at night.
    ctx.fillStyle = theme.ink;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      if (!on[field.group[i]]) continue;
      const v = theme.night ? field.lum[i] : 1 - field.lum[i];
      const r = maxR * Math.pow(v, 0.9);
      if (r < 0.2) continue;
      const x = x0 + ((i % HALF_COLS) + 0.5) * cell;
      const y = y0 + (Math.floor(i / HALF_COLS) + 0.5) * cell;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  // The tiles of the photograph, one per pulled layer, with a paper seam.
  const sw = photo.naturalWidth || photo.width;
  const sh = photo.naturalHeight || photo.height;
  if (sw > 0 && sh > 0) {
    const tw = PORTRAIT_W / TILE_COLS;
    const th = PORTRAIT_H / TILE_ROWS;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.strokeStyle = theme.paper;
    ctx.lineWidth = 1;
    for (const id of opts.pulled) {
      if (!(id in TILE_OF)) continue;
      const t = TILE_OF[id];
      const c = t % TILE_COLS;
      const r = Math.floor(t / TILE_COLS);
      const dx = x0 + c * tw;
      const dy = y0 + r * th;
      ctx.drawImage(photo, (c * sw) / TILE_COLS, (r * sh) / TILE_ROWS, sw / TILE_COLS, sh / TILE_ROWS, dx, dy, tw, th);
      ctx.strokeRect(dx + 0.5, dy + 0.5, tw - 1, th - 1);
    }
  }

  ctx.restore();

  // A hairline round the picture.
  ctx.strokeStyle = theme.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(x0 + 0.5, y0 + 0.5, PORTRAIT_W - 1, PORTRAIT_H - 1);
}

export function drawMeCard(ctx: CanvasRenderingContext2D, opts: MeCardOpts): void {
  const { theme } = opts;
  ctx.save();
  ctx.setTransform(CARD_SCALE, 0, 0, CARD_SCALE, 0, 0);
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  // Paper.
  ctx.fillStyle = theme.paper;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // A hairline frame, inset.
  ctx.strokeStyle = theme.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(FRAME + 0.5, FRAME + 0.5, CARD_W - FRAME * 2 - 1, CARD_H - FRAME * 2 - 1);

  // The one accent: a bar of signal down the left edge, inside the frame.
  ctx.fillStyle = theme.signal;
  ctx.fillRect(FRAME + 1, FRAME + 1, BAR, CARD_H - FRAME * 2 - 2);

  let y = TOP;

  // Kicker.
  setMono(ctx, 400, KICKER_PX, theme);
  ctx.fillStyle = theme.ink3;
  ctx.fillText('The image, on sagarbudhathoki.com', LEFT, y);
  y += KICKER_LH + 14;

  // Title: the image name, large, in the heaviest mono the page loads.
  setMono(ctx, 500, TITLE_PX, theme);
  ctx.fillStyle = theme.ink;
  ctx.fillText(IMAGE_NAME, LEFT, y);
  y += TITLE_LH + 8;

  // The count, and the note under it.
  const lines = meCardLines(opts.pulled);
  setSans(ctx, 500, COUNT_PX, theme);
  ctx.fillStyle = theme.ink;
  ctx.fillText(lines.count, LEFT, y);
  y += COUNT_LH;
  setSans(ctx, 400, NOTE_PX, theme);
  ctx.fillStyle = theme.ink2;
  ctx.fillText(lines.note, LEFT, y);
  y += NOTE_LH + 22;

  // The digests of the pulled layers, in Dockerfile order like the log,
  // the id beside each in the quiet ink. Two columns past six.
  const have = new Set(opts.pulled);
  const rows = LAYERS.filter((l) => have.has(l.id)).slice(0, LAYER_COUNT);
  if (rows.length) {
    setMono(ctx, 400, LIST_PX, theme);
    const digestW = ctx.measureText('000000000000').width + LIST_PX * 0.9;
    const perCol = rows.length > LIST_ROWS ? Math.ceil(rows.length / 2) : rows.length;
    rows.forEach((layer, i) => {
      const col = Math.floor(i / perCol);
      const row = i % perCol;
      const x = LEFT + col * Math.min(LIST_COL_W, Math.floor(COLUMN_W / 2));
      const ly = y + row * LIST_LH;
      ctx.fillStyle = theme.ink;
      ctx.fillText(digestFor(layer.id), x, ly);
      ctx.fillStyle = theme.ink3;
      ctx.fillText(layer.id, x + digestW, ly);
    });
  }

  // The address, bottom left, quiet.
  setMono(ctx, 400, FOOT_PX, theme);
  ctx.fillStyle = theme.ink3;
  ctx.fillText('sagarbudhathoki.com/me', LEFT, FOOT);

  drawPortrait(ctx, opts);

  ctx.restore();
}

// Make sure the page's webfonts are in before the canvas asks for them; a
// canvas draws with whatever is loaded and never waits.
async function fontsReady(theme: CardTheme, pulled: string[]): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const lines = meCardLines(pulled);
  const mono = `${IMAGE_NAME} The image, on sagarbudhathoki.com/me 0123456789abcdef ${LAYERS.map((l) => l.id).join(' ')}`;
  const sans = `${lines.count} ${lines.note}`;
  const specs: [string, string][] = [
    [`400 ${KICKER_PX}px ${theme.mono}`, mono],
    [`500 ${TITLE_PX}px ${theme.mono}`, mono],
    [`500 ${COUNT_PX}px ${theme.sans}`, sans],
    [`400 ${NOTE_PX}px ${theme.sans}`, sans],
  ];
  await Promise.all(
    specs.map(([font, text]) =>
      document.fonts.load(font, text).catch(() => {
        // A family the browser cannot parse just falls back; the card still draws.
      }),
    ),
  );
  await document.fonts.ready;
}

// Fetch and decode a picture; resolves once it can be drawn.
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (typeof img.decode === 'function') img.decode().then(() => resolve(img), () => resolve(img));
      else resolve(img);
    };
    img.onerror = () => reject(new Error(`Could not load ${src}`));
    img.src = src;
  });
}

export const ME_SMALL_SRC = '/me/portrait-s.jpg';
export const ME_PHOTO_SRC = '/me/portrait.jpg';

// Load the two pictures and the fonts, draw on an unattached canvas and
// hand back a PNG.
export async function meCardBlob(pulled: string[]): Promise<Blob> {
  const theme = readMeTheme();
  const [small, photo] = await Promise.all([loadImage(ME_SMALL_SRC), loadImage(ME_PHOTO_SRC), fontsReady(theme, pulled)]);
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W * CARD_SCALE;
  canvas.height = CARD_H * CARD_SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No 2d context');
  drawMeCard(ctx, { pulled, theme, small, photo });
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not encode the card'));
    }, 'image/png');
  });
}
