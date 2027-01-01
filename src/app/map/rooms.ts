// The floor plan behind /map. Every public page is a room, rooms are grouped
// into wings. Titles come from the registries that already own them (games,
// learn pages, blog posts) so nothing is typed twice. Pure: no DOM, no React.

import { GAMES } from '@/app/play/games';
import { LEARN } from '@/app/learn/pages';

export interface Room {
  // Normalized path, no trailing slash, root is "/". Matches what
  // src/lib/visited.ts stores.
  path: string;
  title: string;
  // One dry line, shown under the path when present.
  note?: string;
}

export interface Wing {
  name: string;
  rooms: Room[];
}

export interface PostRef {
  slug: string;
  title: string;
}

export function buildWings(posts: PostRef[]): Wing[] {
  return [
    {
      name: 'Front of house',
      rooms: [
        { path: '/', title: 'Go on. Break it.', note: 'the home page, a platform you can take down' },
        { path: '/work', title: 'Work' },
        { path: '/resume', title: 'Resume' },
        { path: '/me', title: 'The image', note: 'me as a container image, twelve layers' },
        { path: '/ask', title: 'Ask', note: 'any question, answered from the record' },
        { path: '/status', title: 'Status', note: 'this site has an SLO' },
        { path: '/trace', title: 'Trace', note: 'your request, hop by hop' },
        { path: '/run', title: 'Run it', note: 'the site as a container image' },
        { path: '/runbook', title: 'Runbook', note: 'if this site is down' },
        { path: '/machines', title: 'For machines', note: 'everything here a program can read' },
        { path: '/system', title: 'System', note: 'how this site runs, every light live' },
        { path: '/verify', title: 'Verify', note: 'is this the real site' },
        { path: '/reports', title: 'Reports', note: 'the monthly review, drafted by the system' },
        { path: '/accessibility', title: 'Accessibility', note: 'measured, not claimed' },
        { path: '/colophon', title: 'Colophon' },
        { path: '/map', title: 'Map', note: 'you are standing in it' },
      ],
    },
    {
      name: 'Writing',
      rooms: [
        { path: '/blog', title: 'Writing' },
        { path: '/writing/redis-keys-outage', title: 'The 19 minute outage', note: 'a real postmortem' },
        ...posts.map((p) => ({ path: `/blog/${p.slug}`, title: p.title })),
      ],
    },
    {
      name: 'Play',
      rooms: [
        { path: '/play', title: 'Play', note: 'the arcade' },
        ...GAMES.map((g) => ({ path: `/play/${g.slug}`, title: g.title })),
      ],
    },
    {
      name: 'Learn',
      rooms: [
        { path: '/learn', title: 'Learn', note: 'the field guide' },
        ...LEARN.map((p) => ({ path: `/learn/${p.slug}`, title: p.title })),
      ],
    },
    {
      name: 'Tools',
      rooms: [
        { path: '/tools', title: 'Tools', note: 'nine utilities, one room' },
        { path: '/cheatsheet', title: 'Cheat sheet', note: 'one page for the wall' },
      ],
    },
    {
      name: 'The lab',
      rooms: [
        { path: '/drill', title: 'The drill', note: 'a pager goes off, five rooms, one clock' },
        { path: '/terminal', title: 'sagar.sh', note: 'a shell' },
        { path: '/vim', title: 'Vim Dojo' },
        { path: '/3d', title: 'The 3D site', note: 'the old front door' },
      ],
    },
    {
      name: 'Basement',
      rooms: [{ path: '/404', title: 'A room that does not exist', note: 'you have to get lost to find it' }],
    },
  ];
}

/** Every room path on the plan, in display order. */
export function allPaths(wings: Wing[]): string[] {
  return wings.flatMap((w) => w.rooms.map((r) => r.path));
}

/** How many rooms on the plan appear in the visited list. Paths in the list
 *  that are not rooms (tag pages, drafts) do not count. */
export function countVisited(wings: Wing[], visited: string[]): number {
  const seen = new Set(visited);
  return allPaths(wings).filter((p) => seen.has(p)).length;
}
