'use client';

// "Share as image" on /status: the numbers the page holds at the moment of
// the press, drawn as a paper card, 1200 by 630 painted at 2x, and handed
// to the share sheet where files can be shared, otherwise saved as a PNG.
// Nothing here fetches; the page passes what it has. The drawing is a pure
// function of the data and a 2d context, so a harness can call it too.

import { useEffect, useRef, useState } from 'react';
import { CARD_H, CARD_SCALE, CARD_W, readTheme } from '@/components/Play/card';
import { unlockDiscovery } from '@/lib/discoveries';
import { percent } from '@/lib/status';
import styles from './share.module.css';

export interface ShareData {
  up: boolean | null; // null before any probe
  ratio: number | null; // availability 0..1 over thirty days
  leftMin: number; // error budget minutes left
  budgetMin: number;
  lastSha: string | null; // newest successful deploy, 7 chars
  lastMsg: string | null;
  frequency: string; // e.g. "1.3 a week"
  lead: string | null; // e.g. "3 min 49 s"
  failRate: string; // e.g. "10.5%"
  restore: string | null;
  bands: { frequency: string; lead: string; fail: string; restore: string }; // "Elite" | "High" | "Medium" | "Low"
  journeys: { passed: number; total: number } | null;
  quality: { perf: number | null; axe: number | null } | null; // home perf, axe findings
  at: number; // epoch ms of the snapshot being shared
}

type State = 'idle' | 'shared' | 'saved' | 'failed';

// The paper palette, written out: a canvas cannot read CSS variables, and
// the card is paper whatever theme the page is in.
const PAPER = '#f4f2ed';
const INK = '#1b1a17';
const INK2 = '#5a5750';
const INK3 = '#66615a';
const RULE = '#d8d3ca';
const SIGNAL = '#bd4111';

export interface CardFonts {
  // Full font-family lists, ready for ctx.font.
  sans: string;
  mono: string;
}

const FALLBACK_FONTS: CardFonts = {
  sans: 'Archivo, system-ui, sans-serif',
  mono: '"IBM Plex Mono", ui-monospace, monospace',
};

// Geometry in card units (not device pixels); the frame is the visit card's.
const FRAME = 24;
const BAR = 6;
const LEFT = FRAME + BAR + 58;
const RIGHT = CARD_W - FRAME - 56;
const WIDTH = RIGHT - LEFT;
const GAP = 24;
const TILE_W = (WIDTH - GAP * 3) / 4;

// Baselines, top to bottom.
const KICKER_Y = 104;
const TITLE_Y = 200;
const ROW1_Y = 244;
const ROW2_Y = 360;
const LINE_Y = 516;
const FOOT_Y = 570;
// Inside a row: the rule, then the key, the value, and the small line under it.
const KEY_DY = 26;
const VALUE_DY = 76;
const SMALL_DY = 108;

const KICKER_PX = 22;
const TITLE_PX = 84;
const TITLE_MIN = 56;
const KEY_PX = 18;
const VALUE_PX = 40;
const VALUE_MIN = 20;
const SMALL_PX = 18;
const LINE_PX = 27;
const LINE_MIN = 20;
const FOOT_PX = 22;
const DOT_R = 7;

const sans = (weight: number, px: number, f: CardFonts) => `${weight} ${px}px ${f.sans}`;
const mono = (weight: number, px: number, f: CardFonts) => `${weight} ${px}px ${f.mono}`;

const UTC = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
  hourCycle: 'h23',
});

// Set the font at `px`, then step it down two pixels at a time until the
// text fits in `max`, never under `min`. Returns the size it settled on.
function fit(ctx: CanvasRenderingContext2D, text: string, max: number, px: number, min: number, font: (px: number) => string): number {
  let size = px;
  ctx.font = font(size);
  while (size > min && ctx.measureText(text).width > max) {
    size -= 2;
    ctx.font = font(size);
  }
  return size;
}

// A line that is too long even at the floor loses its tail to an ellipsis.
function clip(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1).trimEnd();
  return `${s}…`;
}

// The words on the card and beside it in the share sheet, in one place.
export function statusCardLines(d: ShareData) {
  const now = d.up === null ? 'No probe yet' : d.up ? 'Up' : 'Down';
  const availability = d.ratio === null ? 'no data' : `${percent(d.ratio)}%`;
  const budget = { big: d.leftMin.toFixed(1), small: ` of ${d.budgetMin.toFixed(1)} min` };
  const deploy = d.lastSha ?? 'none';
  const parts: string[] = [];
  if (d.journeys) parts.push(`journeys ${d.journeys.passed} of ${d.journeys.total}`);
  if (d.quality && d.quality.perf !== null) parts.push(`home performance ${d.quality.perf}`);
  if (d.quality && d.quality.axe !== null) parts.push(`axe findings ${d.quality.axe}`);
  return {
    now,
    availability,
    budget,
    deploy,
    lead: d.lead ?? 'no data',
    restore: d.restore ?? 'no data',
    third: parts.join(', '),
    when: `${UTC.format(d.at)} UTC`,
    day: new Date(d.at).toISOString().slice(0, 10),
  };
}

function shareText(d: ShareData): string {
  const l = statusCardLines(d);
  const state = d.up === null ? 'has no probe yet' : d.up ? 'is up' : 'is down';
  const avail = d.ratio === null ? '' : ` ${l.availability} over thirty days, ${l.budget.big}${l.budget.small} of error budget left.`;
  const deploy = d.lastSha ? ` Last deploy ${d.lastSha}${d.lastMsg ? `, ${d.lastMsg}` : ''}.` : '';
  return `sagarbudhathoki.com ${state}.${avail}${deploy} Measured, not claimed. sagarbudhathoki.com/status`;
}

interface TileSpec {
  key: string;
  value: string;
  // Drawn after the value at half its size, in the third ink.
  tail?: string;
  // A dot before the value: the page's colour for up, the quiet one for down.
  dot?: 'up' | 'down';
  // The band word under a delivery tile, or a small line under the value.
  band?: string;
  small?: string;
}

function drawTile(ctx: CanvasRenderingContext2D, x: number, y: number, t: TileSpec, f: CardFonts) {
  const inner = TILE_W - 4;
  ctx.textAlign = 'left';

  // The key, in the third ink.
  ctx.fillStyle = INK3;
  fit(ctx, t.key, inner, KEY_PX, 12, (px) => mono(400, px, f));
  ctx.fillText(clip(ctx, t.key, inner), x, y + KEY_DY);

  // The value, with its dot and tail, sized together so the row reads as one.
  const dotW = t.dot ? DOT_R * 2 + 10 : 0;
  let px = VALUE_PX;
  const measure = () => {
    ctx.font = mono(500, px, f);
    let w = ctx.measureText(t.value).width;
    if (t.tail) {
      ctx.font = mono(400, Math.round(px / 2), f);
      w += ctx.measureText(t.tail).width;
    }
    return w + dotW;
  };
  while (px > VALUE_MIN && measure() > inner) px -= 2;
  let vx = x;
  if (t.dot) {
    ctx.fillStyle = t.dot === 'up' ? SIGNAL : INK3;
    ctx.beginPath();
    ctx.arc(x + DOT_R, y + VALUE_DY - px * 0.36, DOT_R, 0, Math.PI * 2);
    ctx.fill();
    vx += dotW;
  }
  ctx.font = mono(500, px, f);
  ctx.fillStyle = INK;
  const value = clip(ctx, t.value, inner - dotW);
  ctx.fillText(value, vx, y + VALUE_DY);
  if (t.tail) {
    const w = ctx.measureText(value).width;
    ctx.font = mono(400, Math.round(px / 2), f);
    ctx.fillStyle = INK3;
    ctx.fillText(t.tail, vx + w, y + VALUE_DY);
  }

  // The band word in small caps, the elite one in signal as on the page.
  if (t.band) {
    ctx.font = mono(400, SMALL_PX, f);
    const caps = 'fontVariantCaps' in ctx;
    if (caps) ctx.fontVariantCaps = 'small-caps';
    ctx.fillStyle = t.band.toLowerCase() === 'elite' ? SIGNAL : INK3;
    ctx.fillText(caps ? t.band.toLowerCase() : t.band.toUpperCase(), x, y + SMALL_DY);
    if (caps) ctx.fontVariantCaps = 'normal';
  } else if (t.small) {
    ctx.font = mono(400, SMALL_PX, f);
    ctx.fillStyle = INK3;
    ctx.fillText(clip(ctx, t.small, inner), x, y + SMALL_DY);
  }
}

function drawRow(ctx: CanvasRenderingContext2D, y: number, tiles: TileSpec[], f: CardFonts) {
  ctx.strokeStyle = RULE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(LEFT, y + 0.5);
  ctx.lineTo(RIGHT, y + 0.5);
  ctx.stroke();
  tiles.forEach((t, i) => drawTile(ctx, LEFT + i * (TILE_W + GAP), y, t, f));
}

/** Draw the card on a 2d context, 1200 by 630 card units at CARD_SCALE. */
export function drawStatusCard(ctx: CanvasRenderingContext2D, d: ShareData, fonts: CardFonts = FALLBACK_FONTS): void {
  const l = statusCardLines(d);
  ctx.save();
  ctx.setTransform(CARD_SCALE, 0, 0, CARD_SCALE, 0, 0);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  // Paper, a hairline frame, and one bar of signal down the left edge.
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.strokeStyle = RULE;
  ctx.lineWidth = 1;
  ctx.strokeRect(FRAME + 0.5, FRAME + 0.5, CARD_W - FRAME * 2 - 1, CARD_H - FRAME * 2 - 1);
  ctx.fillStyle = SIGNAL;
  ctx.fillRect(FRAME + 1, FRAME + 1, BAR, CARD_H - FRAME * 2 - 2);

  // Kicker.
  ctx.font = mono(400, KICKER_PX, fonts);
  ctx.fillStyle = INK3;
  ctx.fillText('sagarbudhathoki.com/status', LEFT, KICKER_Y);

  // Title, shrunk until it holds on one line.
  ctx.fillStyle = INK;
  fit(ctx, 'This site has an SLO', WIDTH, TITLE_PX, TITLE_MIN, (px) => sans(600, px, fonts));
  ctx.fillText('This site has an SLO', LEFT, TITLE_Y);

  // Availability: now, the ratio, the budget, the last deploy.
  drawRow(
    ctx,
    ROW1_Y,
    [
      { key: 'Now', value: l.now, dot: d.up === null ? undefined : d.up ? 'up' : 'down' },
      { key: 'Availability, 30 days', value: l.availability },
      { key: 'Error budget left', value: l.budget.big, tail: l.budget.small },
      { key: 'Last deploy', value: l.deploy, small: d.lastMsg ?? undefined },
    ],
    fonts,
  );

  // Delivery: the four DORA figures with their bands.
  drawRow(
    ctx,
    ROW2_Y,
    [
      { key: 'Deployment frequency', value: d.frequency, band: d.bands.frequency },
      { key: 'Lead time for changes', value: l.lead, band: d.bands.lead },
      { key: 'Change failure rate', value: d.failRate, band: d.bands.fail },
      { key: 'Time to restore', value: l.restore, band: d.bands.restore },
    ],
    fonts,
  );

  // The third line: journeys and quality, whichever are known.
  if (l.third) {
    ctx.fillStyle = INK2;
    fit(ctx, l.third, WIDTH, LINE_PX, LINE_MIN, (px) => sans(400, px, fonts));
    ctx.fillText(clip(ctx, l.third, WIDTH), LEFT, LINE_Y);
  }

  // Foot: when, and the one claim the page makes.
  ctx.font = mono(400, FOOT_PX, fonts);
  ctx.fillStyle = INK3;
  ctx.textAlign = 'left';
  ctx.fillText(l.when, LEFT, FOOT_Y);
  ctx.textAlign = 'right';
  ctx.fillText('measured, not claimed', RIGHT, FOOT_Y);

  ctx.restore();
}

// The page's families, from the tokens next/font sets on <body>; the
// colours are not read, the card is always paper.
function pageFonts(): CardFonts {
  try {
    const t = readTheme();
    return { sans: t.sans, mono: t.mono };
  } catch {
    return FALLBACK_FONTS;
  }
}

// Make sure the faces the card uses are in before the canvas asks for
// them; a canvas draws with whatever is loaded and never waits.
async function fontsReady(f: CardFonts): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const specs = [sans(600, TITLE_PX, f), sans(400, LINE_PX, f), mono(500, VALUE_PX, f), mono(400, KICKER_PX, f)];
  await Promise.all(
    specs.map((spec) =>
      document.fonts.load(spec).catch(() => {
        // A family the browser cannot parse just falls back; the card still draws.
      }),
    ),
  );
  await document.fonts.ready;
}

/** Load the fonts, draw on an unattached canvas and hand back a PNG. */
export async function statusCardBlob(d: ShareData): Promise<Blob> {
  const fonts = pageFonts();
  await fontsReady(fonts);
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W * CARD_SCALE;
  canvas.height = CARD_H * CARD_SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No 2d context');
  drawStatusCard(ctx, d, fonts);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not encode the card'));
    }, 'image/png');
  });
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Safari wants the URL alive until the save has started.
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export default function ShareStatus({ data }: { data: ShareData }) {
  const [state, setState] = useState<State>('idle');
  const busy = useRef(false);
  useEffect(() => {
    if (state === 'idle') return;
    const id = window.setTimeout(() => setState('idle'), 1800);
    return () => window.clearTimeout(id);
  }, [state]);

  const caption = state === 'shared' ? 'Shared' : state === 'saved' ? 'Saved' : state === 'failed' ? 'Could not share' : 'Share as image';

  const run = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const blob = await statusCardBlob(data);
      const name = `status-${statusCardLines(data).day}.png`;
      const text = shareText(data);
      const file = typeof File === 'function' ? new File([blob], name, { type: 'image/png' }) : null;
      const nav = navigator;
      if (file && typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] })) {
        try {
          await nav.share({ files: [file], title: 'sagarbudhathoki.com/status', text });
          setState('shared');
          unlockDiscovery('shared-status');
        } catch (err) {
          // Closing the sheet is not a failure.
          setState(err instanceof Error && err.name === 'AbortError' ? 'idle' : 'failed');
        }
        return;
      }
      download(blob, name);
      setState('saved');
      unlockDiscovery('shared-status');
    } catch {
      setState('failed');
    } finally {
      busy.current = false;
    }
  };

  return (
    <div className={styles.row}>
      <button
        type="button"
        className={styles.share}
        onClick={run}
        aria-live="polite"
        // The label while idle; once the caption says Saved or Shared, that
        // is the name, so the change is what gets read out.
        aria-label={state === 'idle' ? 'Share the status as an image' : undefined}
        data-testid="share-status"
        data-cursor="Share"
      >
        {caption}
      </button>
    </div>
  );
}
