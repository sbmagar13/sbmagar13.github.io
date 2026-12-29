// The "Share as image" card: a result from one of the dailies drawn as a
// small paper and ink card, 1200 by 630, painted at 2x so it stays sharp
// wherever it lands. Pure drawing on a 2d context; nothing here touches
// React. Colours and families are read from the page tokens at draw time,
// so the card matches the theme the player was looking at.

export const CARD_W = 1200;
export const CARD_H = 630;
export const CARD_SCALE = 2;

export interface CardTheme {
  paper: string;
  ink: string;
  ink2: string;
  ink3: string;
  rule: string;
  signal: string;
  // Full font-family lists, ready for ctx.font.
  sans: string;
  mono: string;
}

export interface CardOpts {
  // The path under /play, for the address in the corner.
  slug: string;
  // The game, as the title.
  title: string;
  // The date line, in the secondary ink.
  label: string;
  // The block string: █▓░· and spaces.
  grid: string;
  // One to three short lines under the grid.
  lines: string[];
  theme?: CardTheme;
}

const DAY: Omit<CardTheme, 'sans' | 'mono'> = {
  paper: '#eceeea',
  ink: '#15191d',
  ink2: '#4f5a55',
  ink3: '#626c67',
  rule: '#cbd0c8',
  signal: '#b5276e',
};

const NIGHT: Omit<CardTheme, 'sans' | 'mono'> = {
  paper: '#121a21',
  ink: '#e6e8e2',
  ink2: '#a4ada6',
  ink3: '#808c86',
  rule: '#2b3741',
  signal: '#f08bc1',
};

const SANS_FALLBACK = 'Archivo, system-ui, sans-serif';
const MONO_FALLBACK = '"IBM Plex Mono", ui-monospace, monospace';

// The page tokens, with the defaults above when one is missing. The colour
// tokens live on <html>; the font variables are set on <body> by next/font.
export function readTheme(): CardTheme {
  const root = document.documentElement;
  const rootStyle = getComputedStyle(root);
  const bodyStyle = document.body ? getComputedStyle(document.body) : rootStyle;
  const base = root.getAttribute('data-theme') === 'night' ? NIGHT : DAY;
  const token = (name: string, fallback: string) => rootStyle.getPropertyValue(name).trim() || fallback;
  const family = (name: string, fallback: string) => {
    const v = bodyStyle.getPropertyValue(name).trim() || rootStyle.getPropertyValue(name).trim();
    return v ? `${v}, ${fallback}` : fallback;
  };
  return {
    paper: token('--paper', base.paper),
    ink: token('--ink', base.ink),
    ink2: token('--ink-2', base.ink2),
    ink3: token('--ink-3', base.ink3),
    rule: token('--rule', base.rule),
    signal: token('--signal', base.signal),
    sans: family('--font-archivo', SANS_FALLBACK),
    mono: family('--font-plex-mono', MONO_FALLBACK),
  };
}

// Break a line on spaces so no piece is wider than `max`. A single word
// wider than that stays whole; the canvas clips nothing, it just runs long.
export function wrapText(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (line && ctx.measureText(next).width > max) {
      out.push(line);
      line = w;
    } else {
      line = next;
    }
  }
  if (line) out.push(line);
  return out.length ? out : [''];
}

// Cut a block string into rows of at most `perRow` cells, respecting any
// spaces already in it as row hints when they fall near the cut.
export function wrapGrid(grid: string, perRow: number): string[] {
  const cells = Array.from(grid.replace(/\s+/g, ''));
  if (perRow < 1) return [cells.join('')];
  const rows: string[] = [];
  for (let i = 0; i < cells.length; i += perRow) rows.push(cells.slice(i, i + perRow).join(''));
  return rows.length ? rows : [''];
}

// The block glyphs usually come from a fallback face (Plex Mono has no
// block elements), and those faces disagree wildly about how tall a █ is.
// So the grid is sized by the ink of the glyph, not by the font size.
interface GridMetrics {
  // Font size that makes a █ `height` units tall.
  px: number;
  // Width of one cell, and the ink of a █ above and below the baseline.
  cell: number;
  ascent: number;
  height: number;
}

interface Layout {
  titleLines: string[];
  // Target ink height of a block, in card units.
  gridH: number;
  grid: GridMetrics;
  gridRows: string[];
  bodyLines: string[];
  total: number;
}

// Margins, in card units (not device pixels).
const FRAME = 24;
const BAR = 6;
const LEFT = FRAME + BAR + 58;
const RIGHT = CARD_W - FRAME - 56;
const TOP = FRAME + 60;
const FOOT = CARD_H - FRAME - 60;

const TITLE_PX = 64;
const TITLE_LH = 72;
const LABEL_PX = 28;
const LABEL_LH = 38;
const BODY_PX = 32;
const BODY_LH = 42;
const GRID_MAX = 120;
const GRID_MIN = 40;
const GRID_GAP = 8;

function setSans(ctx: CanvasRenderingContext2D, weight: number, px: number, theme: CardTheme) {
  ctx.font = `${weight} ${px}px ${theme.sans}`;
}

function setMono(ctx: CanvasRenderingContext2D, px: number, theme: CardTheme) {
  ctx.font = `400 ${px}px ${theme.mono}`;
}

function inkOf(m: TextMetrics, px: number): { ascent: number; descent: number } {
  // Older engines leave the bounding box out; a plain guess keeps the card drawing.
  const ascent = typeof m.actualBoundingBoxAscent === 'number' ? m.actualBoundingBoxAscent : px * 0.8;
  const descent = typeof m.actualBoundingBoxDescent === 'number' ? m.actualBoundingBoxDescent : px * 0.2;
  return { ascent, descent };
}

function gridMetrics(ctx: CanvasRenderingContext2D, theme: CardTheme, height: number): GridMetrics {
  // The bounding box comes back relative to the current baseline, so
  // measure the way the grid is drawn: on the alphabetic baseline.
  const prev = ctx.textBaseline;
  ctx.textBaseline = 'alphabetic';
  setMono(ctx, 100, theme);
  const probe = inkOf(ctx.measureText('█'), 100);
  const inkPer100 = Math.max(20, probe.ascent + probe.descent);
  const px = Math.max(16, Math.min(260, Math.round((100 * height) / inkPer100)));
  setMono(ctx, px, theme);
  const m = ctx.measureText('█');
  const { ascent, descent } = inkOf(m, px);
  // Cells snap to half a unit, a whole device pixel at 2x, so adjacent
  // blocks meet without a seam.
  const cell = Math.round(Math.max(m.width, px * 0.4) * 2) / 2;
  ctx.textBaseline = prev;
  return { px, cell, ascent, height: ascent + descent };
}

// Measure everything at a grid height, so the fit loop can shrink the grid
// until the card holds it.
function measure(ctx: CanvasRenderingContext2D, opts: CardOpts, theme: CardTheme, gridH: number): Layout {
  const width = RIGHT - LEFT;
  setSans(ctx, 600, TITLE_PX, theme);
  const titleLines = wrapText(ctx, opts.title, width);
  const grid = gridMetrics(ctx, theme, gridH);
  const perRow = Math.max(1, Math.floor(width / grid.cell));
  const gridRows = wrapGrid(opts.grid, perRow);
  setSans(ctx, 500, BODY_PX, theme);
  const bodyLines = opts.lines.slice(0, 3).flatMap((l) => wrapText(ctx, l, width));
  const total =
    titleLines.length * TITLE_LH +
    6 +
    LABEL_LH +
    36 +
    gridRows.length * (grid.height + GRID_GAP) -
    GRID_GAP +
    28 +
    bodyLines.length * BODY_LH;
  return { titleLines, gridH, grid, gridRows, bodyLines, total };
}

export function drawCard(ctx: CanvasRenderingContext2D, opts: CardOpts): void {
  const theme = opts.theme ?? readTheme();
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

  // Fit: shrink the grid until the stack fits above the footer.
  const avail = FOOT - TOP - 24;
  let layout = measure(ctx, opts, theme, GRID_MAX);
  while (layout.total > avail && layout.gridH > GRID_MIN) {
    layout = measure(ctx, opts, theme, Math.max(GRID_MIN, layout.gridH - 8));
  }

  // The stack sits at the top, like a letterhead, unless it is short, in
  // which case it floats up a little from the middle.
  let y = Math.max(TOP, Math.min(TOP + 40, Math.round((TOP + FOOT - layout.total) / 2 - 20)));

  // Title.
  setSans(ctx, 600, TITLE_PX, theme);
  ctx.fillStyle = theme.ink;
  for (const line of layout.titleLines) {
    ctx.fillText(line, LEFT, y);
    y += TITLE_LH;
  }
  y += 6;

  // Date line.
  setSans(ctx, 400, LABEL_PX, theme);
  ctx.fillStyle = theme.ink2;
  ctx.fillText(opts.label, LEFT, y);
  y += LABEL_LH + 36;

  // The grid, one glyph at a time so the dots can be quieter than the
  // blocks. Blocks sit on their measured ink; a dot is centred in the cell.
  const g = layout.grid;
  setMono(ctx, g.px, theme);
  ctx.textBaseline = 'alphabetic';
  const dot = inkOf(ctx.measureText('·'), g.px);
  for (const row of layout.gridRows) {
    let x = LEFT;
    for (const ch of Array.from(row)) {
      const isDot = ch === '·';
      ctx.fillStyle = isDot ? theme.ink3 : theme.ink;
      const w = ctx.measureText(ch).width;
      const baseline = isDot ? y + g.height / 2 + (dot.ascent - dot.descent) / 2 : y + g.ascent;
      ctx.fillText(ch, Math.round((x + (g.cell - w) / 2) * 2) / 2, baseline);
      x += g.cell;
    }
    y += g.height + GRID_GAP;
  }
  ctx.textBaseline = 'top';
  y += 28 - GRID_GAP;

  // The score lines: the first in ink, the rest in the secondary ink.
  setSans(ctx, 500, BODY_PX, theme);
  layout.bodyLines.forEach((line, i) => {
    ctx.fillStyle = i === 0 ? theme.ink : theme.ink2;
    ctx.fillText(line, LEFT, y);
    y += BODY_LH;
  });

  // The address, bottom right, quiet.
  setMono(ctx, 22, theme);
  ctx.fillStyle = theme.ink3;
  ctx.textAlign = 'right';
  ctx.fillText(`sagarbudhathoki.com/play/${opts.slug}`, RIGHT, FOOT);

  ctx.restore();
}

// Make sure the page's webfonts are in before the canvas asks for them; a
// canvas draws with whatever is loaded and never waits. The families come
// split by unicode range, and the block glyphs live in a range nothing on
// the page may have used yet, so the load names the text it is for.
async function fontsReady(theme: CardTheme, opts: CardOpts): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const prose = `${opts.title} ${opts.label} ${opts.lines.join(' ')} sagarbudhathoki.com/play/${opts.slug}`;
  const specs: [string, string][] = [
    [`600 ${TITLE_PX}px ${theme.sans}`, prose],
    [`400 ${LABEL_PX}px ${theme.sans}`, prose],
    [`500 ${BODY_PX}px ${theme.sans}`, prose],
    [`400 100px ${theme.mono}`, `${opts.grid}█▓░·${prose}`],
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

// Draw on an unattached canvas and hand back a PNG.
export async function cardBlob(opts: CardOpts): Promise<Blob> {
  const theme = opts.theme ?? readTheme();
  await fontsReady(theme, opts);
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W * CARD_SCALE;
  canvas.height = CARD_H * CARD_SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No 2d context');
  drawCard(ctx, { ...opts, theme });
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not encode the card'));
    }, 'image/png');
  });
}
