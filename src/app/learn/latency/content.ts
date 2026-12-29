// =============================================================================
// Data for the latency ladder. Every figure here is a published number; the
// page computes everything else (human scale, ratios, light in fibre) from
// these so nothing is hand typed twice.
//
// Figures: Colin Scott's interactive chart "Latency numbers every programmer
// should know", read at its 2020 setting. The chart extends the list Jeff
// Dean showed in his talks and the table in Peter Norvig's "Teach yourself
// programming in ten years". All values are approximate and rounded.
// =============================================================================

import type { LatLon } from '@/components/Atlas/geo';
import type { RegionId } from '@/components/Site/visitor';

export type Group = 'cpu' | 'storage' | 'network';

export interface Rung {
  id: string;
  // What it says on the ladder. Short, because at 360px the label column is
  // about 25 characters wide.
  label: string;
  // A quieter second line on the ladder, where the short label needs it.
  sub?: string;
  // The fuller name for the table.
  table: string;
  // The published figure, in nanoseconds.
  ns: number;
  group: Group;
}

export const RUNGS: Rung[] = [
  { id: 'l1', label: 'L1 cache reference', table: 'L1 cache reference', ns: 1, group: 'cpu' },
  { id: 'branch', label: 'Branch mispredict', table: 'Branch mispredict', ns: 3, group: 'cpu' },
  { id: 'l2', label: 'L2 cache reference', table: 'L2 cache reference', ns: 4, group: 'cpu' },
  { id: 'mutex', label: 'Mutex lock, unlock', table: 'Mutex lock and unlock', ns: 17, group: 'cpu' },
  { id: 'memory', label: 'Main memory reference', table: 'Main memory reference', ns: 100, group: 'cpu' },
  { id: 'zippy', label: 'Compress 1 KB (Zippy)', table: 'Compress 1 KB with Zippy', ns: 2_000, group: 'cpu' },
  { id: 'mem1mb', label: 'Read 1 MB from memory', table: 'Read 1 MB sequentially from memory', ns: 3_000, group: 'cpu' },
  { id: 'ssdrand', label: 'SSD random read', table: 'SSD random read', ns: 16_000, group: 'storage' },
  { id: 'ssd1mb', label: 'Read 1 MB from SSD', table: 'Read 1 MB sequentially from SSD', ns: 49_000, group: 'storage' },
  { id: 'dc', label: 'Datacenter round trip', table: 'Round trip within the same datacenter', ns: 500_000, group: 'network' },
  { id: 'disk1mb', label: 'Read 1 MB from disk', table: 'Read 1 MB sequentially from disk', ns: 825_000, group: 'storage' },
  { id: 'seek', label: 'Disk seek', table: 'Disk seek', ns: 2_000_000, group: 'storage' },
  {
    id: 'atlantic',
    label: 'California to Netherlands',
    sub: 'packet, there and back',
    table: 'Packet round trip, California to the Netherlands',
    ns: 150_000_000,
    group: 'network',
  },
];

export function rung(id: string): Rung {
  const r = RUNGS.find((x) => x.id === id);
  if (!r) throw new Error(`unknown rung ${id}`);
  return r;
}

// The three regions this site measures from the visitor's browser, with
// the coordinates the home page atlas uses for them.
export interface Region {
  id: RegionId;
  city: string;
  pos: LatLon;
}

export const REGIONS: Region[] = [
  { id: 'eu-north-1', city: 'Stockholm', pos: { lat: 59.33, lon: 18.07 } },
  { id: 'eu-west-1', city: 'Dublin', pos: { lat: 53.35, lon: -6.26 } },
  { id: 'eu-central-1', city: 'Frankfurt', pos: { lat: 50.11, lon: 8.68 } },
];

// Light in silica glass fibre, about two thirds of its speed in vacuum
// (refractive index about 1.47). The same constant the Ping game uses.
export const FIBRE_KM_PER_S = 204_000;

// Below this the visitor is effectively in the city and a straight line
// round trip would read as zero, which is not a useful rung.
export const SAME_PLACE_KM = 100;

// Reference points for the chart's transatlantic rung, so the prose can
// compare the published 150 ms with what physics alone would allow.
export const SAN_FRANCISCO: LatLon = { lat: 37.77, lon: -122.42 };
export const AMSTERDAM: LatLon = { lat: 52.37, lon: 4.9 };

export const SOURCES = {
  chart: {
    label: 'Colin Scott, Latency numbers every programmer should know (interactive, year set to 2020)',
    href: 'https://colin-scott.github.io/personal_website/research/interactive_latency.html',
  },
  norvig: {
    label: 'Peter Norvig, Teach yourself programming in ten years',
    href: 'https://norvig.com/21-days.html#answers',
  },
  dean: {
    label: 'Jeff Dean, Software engineering advice from building large-scale distributed systems (2007 Stanford lecture)',
    href: 'https://static.googleusercontent.com/media/research.google.com/en//people/jeff/stanford-295-talk.pdf',
  },
} as const;
