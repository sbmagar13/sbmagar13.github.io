// The share card for /map: what this browser has done on the site, drawn as
// a paper and ink card, 1200 by 630, painted at 2x. The left side is the
// tally (rooms, stamps, layers, the drill time when there is one); the right
// side is the plan in miniature, one square per room, inked where you have
// been. Pure drawing on a 2d context, no React. Sizes, tokens and the frame
// follow the game card in ../Play/card.ts, and the theme is read the same way.

import { CARD_H, CARD_SCALE, CARD_W, readTheme, wrapText, type CardTheme } from '@/components/Play/card';
import { fmtClock } from '@/lib/drill';

export interface VisitSummary {
  rooms: number;
  roomsTotal: number;
  stamps: number;
  stampsTotal: number;
  layers: number;
  layersTotal: number;
  // The best drill finish, or null when the drill was never closed.
  drillBestMs: number | null;
  // One flag per room on the plan, in plan order: true once visited. This is
  // what the grid draws.
  inked: boolean[];
  // Titles of the visited rooms, for the share text.
  roomTitles: string[];
}

export interface VisitCardOpts {
  summary: VisitSummary;
  theme: CardTheme;
}

// Margins, in card units (not device pixels), the same frame as the game card.
const FRAME = 24;
const BAR = 6;
const LEFT = FRAME + BAR + 58;
const RIGHT = CARD_W - FRAME - 56;
const TOP = FRAME + 60;
const FOOT = CARD_H - FRAME - 60;

const KICKER_PX = 22;
const KICKER_LH = 30;
const TITLE_MAX = 64;
const TITLE_MIN = 44;
const LINE_PX = 26;
const LINE_LH = 38;
const FOOT_PX = 22;
const CAPTION_PX = 20;
const CAPTION_LH = 28;

// The plan in miniature: rows of eight squares inside a hairline frame.
const GRID_COLS = 8;
const CELL_MAX = 34;
const CELL_MIN = 14;
const CELL_GAP = 8;
const GRID_PAD = 18;
const CAPTION_GAP = 12;
// The text column keeps this much air before the grid.
const GUTTER = 48;

function setSans(ctx: CanvasRenderingContext2D, weight: number, px: number, theme: CardTheme) {
  ctx.font = `${weight} ${px}px ${theme.sans}`;
}

function setMono(ctx: CanvasRenderingContext2D, weight: number, px: number, theme: CardTheme) {
  ctx.font = `${weight} ${px}px ${theme.mono}`;
}

// "no stamps", "1 stamp", "4 stamps".
function count(n: number, word: string): string {
  if (n === 0) return `no ${word}s`;
  if (n === 1) return `1 ${word}`;
  return `${n} ${word}s`;
}

// The title and the lines under it, for the card and for the share text.
export function visitCardLines(s: VisitSummary): { title: string; lines: string[] } {
  const title = `${count(s.rooms, 'room')}, ${count(s.stamps, 'stamp')}, ${count(s.layers, 'layer')}`;
  const lines = [
    `${s.rooms} of ${s.roomsTotal} rooms`,
    `${s.stamps} of ${s.stampsTotal} stamps`,
    `${s.layers} of ${s.layersTotal} layers of the image`,
  ];
  if (s.drillBestMs !== null && s.drillBestMs > 0) lines.push(`Drill closed in ${fmtClock(s.drillBestMs)}`);
  return { title, lines: lines.slice(0, 4) };
}

interface Grid {
  cells: boolean[];
  rows: number;
  cell: number;
  // The frame, in card units.
  x: number;
  y: number;
  w: number;
  h: number;
}

// Size the grid from the room count: squares at their nominal size, shrunk
// only when the plan has grown too tall for the card.
function layoutGrid(s: VisitSummary): Grid {
  const n = Math.max(s.inked.length, s.roomsTotal, 1);
  const cells = Array.from({ length: n }, (_, i) => s.inked[i] === true);
  const rows = Math.ceil(n / GRID_COLS);
  const maxInner = FOOT - TOP - CAPTION_GAP - CAPTION_LH - GRID_PAD * 2;
  const cell = Math.max(CELL_MIN, Math.min(CELL_MAX, Math.floor((maxInner - (rows - 1) * CELL_GAP) / rows)));
  const w = GRID_COLS * cell + (GRID_COLS - 1) * CELL_GAP + GRID_PAD * 2;
  const h = rows * cell + (rows - 1) * CELL_GAP + GRID_PAD * 2;
  const block = h + CAPTION_GAP + CAPTION_LH;
  const y = Math.max(TOP, Math.round((CARD_H - block) / 2));
  return { cells, rows, cell, x: RIGHT - w, y, w, h };
}

// The plan: a hairline frame, the squares, the caption.
function drawGrid(ctx: CanvasRenderingContext2D, grid: Grid, theme: CardTheme) {
  ctx.strokeStyle = theme.rule;
  ctx.lineWidth = 1;
  ctx.strokeRect(grid.x + 0.5, grid.y + 0.5, grid.w - 1, grid.h - 1);

  const x0 = grid.x + GRID_PAD;
  const y0 = grid.y + GRID_PAD;
  grid.cells.forEach((on, i) => {
    const c = i % GRID_COLS;
    const r = Math.floor(i / GRID_COLS);
    const x = x0 + c * (grid.cell + CELL_GAP);
    const y = y0 + r * (grid.cell + CELL_GAP);
    if (on) {
      ctx.fillStyle = theme.ink;
      ctx.fillRect(x, y, grid.cell, grid.cell);
    } else {
      ctx.strokeStyle = theme.rule;
      ctx.strokeRect(x + 0.5, y + 0.5, grid.cell - 1, grid.cell - 1);
    }
  });

  setMono(ctx, 400, CAPTION_PX, theme);
  ctx.fillStyle = theme.ink3;
  ctx.fillText('rooms inked', grid.x, grid.y + grid.h + CAPTION_GAP);
}

export function drawVisitCard(ctx: CanvasRenderingContext2D, opts: VisitCardOpts): void {
  const { theme, summary } = opts;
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

  const grid = layoutGrid(summary);
  const columnW = grid.x - GUTTER - LEFT;
  const { title, lines } = visitCardLines(summary);

  let y = TOP;

  // Kicker.
  setMono(ctx, 400, KICKER_PX, theme);
  ctx.fillStyle = theme.ink3;
  ctx.fillText('A visit to sagarbudhathoki.com', LEFT, y);
  y += KICKER_LH + 14;

  // Title: the tally, bold, shrunk until it holds in two lines.
  let titlePx = TITLE_MAX;
  setSans(ctx, 700, titlePx, theme);
  let titleLines = wrapText(ctx, title, columnW);
  while (titleLines.length > 2 && titlePx > TITLE_MIN) {
    titlePx -= 4;
    setSans(ctx, 700, titlePx, theme);
    titleLines = wrapText(ctx, title, columnW);
  }
  const titleLh = Math.round(titlePx * 1.12);
  ctx.fillStyle = theme.ink;
  for (const line of titleLines) {
    ctx.fillText(line, LEFT, y);
    y += titleLh;
  }
  y += 18;

  // The lines under it, in the secondary ink.
  setSans(ctx, 400, LINE_PX, theme);
  ctx.fillStyle = theme.ink2;
  for (const line of lines) {
    ctx.fillText(line, LEFT, y);
    y += LINE_LH;
  }

  // The address, bottom left, quiet.
  setMono(ctx, 400, FOOT_PX, theme);
  ctx.fillStyle = theme.ink3;
  ctx.fillText('sagarbudhathoki.com/map', LEFT, FOOT);

  drawGrid(ctx, grid, theme);

  ctx.restore();
}

// Make sure the page's webfonts are in before the canvas asks for them; a
// canvas draws with whatever is loaded and never waits.
async function fontsReady(theme: CardTheme, summary: VisitSummary): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const { title, lines } = visitCardLines(summary);
  const mono = 'A visit to sagarbudhathoki.com/map rooms inked';
  const sans = `${title} ${lines.join(' ')}`;
  const specs: [string, string][] = [
    [`400 ${KICKER_PX}px ${theme.mono}`, mono],
    [`700 ${TITLE_MAX}px ${theme.sans}`, sans],
    [`400 ${LINE_PX}px ${theme.sans}`, sans],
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

// Load the fonts, draw on an unattached canvas and hand back a PNG.
export async function visitCardBlob(summary: VisitSummary): Promise<Blob> {
  const theme = readTheme();
  await fontsReady(theme, summary);
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W * CARD_SCALE;
  canvas.height = CARD_H * CARD_SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No 2d context');
  drawVisitCard(ctx, { summary, theme });
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not encode the card'));
    }, 'image/png');
  });
}
