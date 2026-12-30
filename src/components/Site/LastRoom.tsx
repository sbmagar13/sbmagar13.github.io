'use client';

// "Last time you were in X. Pick up there." One quiet line under the hero
// lede for a returning visitor. It reads localStorage after mount, so the
// server renders nothing and hydration has nothing to disagree with.
//
// Shown only when the last recorded room is not the home page, the visit
// was more than twenty minutes ago (a quick hop back to the front door is
// not a return), and the room is known: on the floor plan, or under one of
// its hubs (a blog post, a tool page). Blog posts are titled on the server
// only, so those fall back to the path itself.

import { useEffect, useState } from 'react';
import Link from '@/components/Site/Link';
import { readLast } from '@/lib/last';
import { buildWings } from '@/app/map/rooms';
import styles from '@/app/home.module.css';

const MIN_AWAY_MS = 20 * 60 * 1000;

// Rooms whose children are real pages the plan does not list one by one.
const HUBS = ['/blog', '/play', '/learn', '/tools', '/writing'];

function titleFor(path: string): string | null {
  for (const wing of buildWings([])) {
    for (const room of wing.rooms) {
      if (room.path === path) return room.title;
    }
  }
  return HUBS.some((h) => path.startsWith(`${h}/`)) ? path : null;
}

export default function LastRoom() {
  const [room, setRoom] = useState<{ path: string; title: string } | null>(null);

  useEffect(() => {
    const last = readLast();
    if (!last || last.path === '/') return;
    if (Date.now() - last.at < MIN_AWAY_MS) return;
    const title = titleFor(last.path);
    if (!title) return;
    setRoom({ path: last.path, title });
  }, []);

  if (!room) return null;

  return (
    <p className={styles.lastRoom} data-testid="last-room">
      Last time you were in {room.title}.{' '}
      <Link href={room.path} className={styles.inlineLink}>
        Pick up there.
      </Link>
    </p>
  );
}
