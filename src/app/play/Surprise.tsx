'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PICK_LABELS } from '@/components/Fun/status';
import { GAMES } from './games';
import shared from '@/components/Play/play.module.css';

// "Pick one for me": the bored.com button. Picks a game at random, and a
// label at random too, once the page is yours.
export default function Surprise() {
  const router = useRouter();
  const [label, setLabel] = useState(PICK_LABELS[0]);
  useEffect(() => {
    setLabel(PICK_LABELS[Math.floor(Math.random() * PICK_LABELS.length)]);
  }, []);
  return (
    <button
      type="button"
      className={shared.btn}
      onClick={() => {
        const g = GAMES[Math.floor(Math.random() * GAMES.length)];
        router.push(`/play/${g.slug}`);
      }}
    >
      {label}
    </button>
  );
}
