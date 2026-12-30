// The floor plan as geometry: a hall down the left, one corridor per row
// of rooms, every room with a door onto its corridor. Pure, so the walk
// component and a test can both ask where things are. Units are plan
// pixels; the view scrolls, the plan does not scale.

import type { Wing } from './rooms';

export const ROOM_W = 128;
export const ROOM_H = 54;
export const GAP = 10;
export const HALL_W = 48;
export const CORR_H = 40;
export const COLS = 4;
export const PAD = 10;
export const LABEL_H = 22;
// The avatar's radius: how far its centre must stay from a wall.
export const BODY = 6;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RoomBox extends Box {
  path: string;
  title: string;
  wing: string;
  // The door, on the bottom wall, where the corridor runs.
  door: { x: number; y: number };
  // The corridor this room opens onto.
  corridor: number;
}

export interface Plan {
  w: number;
  h: number;
  hall: Box;
  corridors: Box[];
  rooms: RoomBox[];
  labels: { text: string; x: number; y: number }[];
  entrance: { x: number; y: number };
}

/** How many rooms fit in a row of the given width. */
export function colsFor(width: number): number {
  return Math.max(2, Math.min(8, Math.floor((width - HALL_W - 2 * PAD + GAP) / (ROOM_W + GAP))));
}

export function layoutPlan(wings: Wing[], cols: number = COLS): Plan {
  const w = HALL_W + PAD + cols * (ROOM_W + GAP) - GAP + PAD;
  const rooms: RoomBox[] = [];
  const corridors: Box[] = [];
  const labels: Plan['labels'] = [];
  let y = PAD + 6;
  for (const wing of wings) {
    labels.push({ text: wing.name, x: HALL_W + PAD, y: y + 14 });
    y += LABEL_H;
    for (let start = 0; start < wing.rooms.length; start += cols) {
      const row = wing.rooms.slice(start, start + cols);
      const corridor = corridors.length;
      row.forEach((r, i) => {
        const x = HALL_W + PAD + i * (ROOM_W + GAP);
        rooms.push({
          path: r.path,
          title: r.title,
          wing: wing.name,
          x,
          y,
          w: ROOM_W,
          h: ROOM_H,
          door: { x: x + ROOM_W / 2, y: y + ROOM_H },
          corridor,
        });
      });
      // The corridor reaches well into the hall, so a body of radius BODY can
      // always stand in both at once and the walk between them is continuous.
      const cx = HALL_W - 2 * BODY - 8;
      corridors.push({ x: cx, y: y + ROOM_H, w: w - cx - PAD / 2, h: CORR_H });
      y += ROOM_H + CORR_H;
    }
    y += 6;
  }
  const h = y + PAD;
  const hall: Box = { x: PAD, y: PAD, w: HALL_W - PAD, h: h - PAD * 2 };
  return { w, h, hall, corridors, rooms, labels, entrance: { x: PAD + (HALL_W - PAD) / 2, y: PAD + 22 } };
}

/** Whether a point (an avatar centre) can stand here. */
export function walkable(plan: Plan, x: number, y: number): boolean {
  const inside = (b: Box) => x >= b.x + BODY && x <= b.x + b.w - BODY && y >= b.y + BODY && y <= b.y + b.h - BODY;
  if (inside(plan.hall)) return true;
  return plan.corridors.some(inside);
}

/** The room whose door the point is standing at, if any. */
export function doorAt(plan: Plan, x: number, y: number): RoomBox | null {
  for (const r of plan.rooms) {
    if (Math.abs(x - r.door.x) <= 14 && y >= r.door.y && y <= r.door.y + 26) return r;
  }
  return null;
}

/** Which corridor (index) a point is in, or -1 for the hall or nowhere. */
export function corridorAt(plan: Plan, x: number, y: number): number {
  return plan.corridors.findIndex((c) => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h);
}

/**
 * Waypoints from a point to a room's door: along the corridor to the hall,
 * down or up the hall, along the target corridor to the door. Straight
 * lines only; the hall is the only junction.
 */
export function routeTo(plan: Plan, from: { x: number; y: number }, room: RoomBox): { x: number; y: number }[] {
  const hallX = plan.hall.x + plan.hall.w / 2;
  const target = { x: room.door.x, y: room.door.y + 14 };
  const here = corridorAt(plan, from.x, from.y);
  if (here === room.corridor) return [target];
  const out: { x: number; y: number }[] = [];
  if (here >= 0) out.push({ x: hallX, y: from.y });
  else out.push({ x: hallX, y: from.y });
  out.push({ x: hallX, y: target.y });
  out.push(target);
  return out;
}
