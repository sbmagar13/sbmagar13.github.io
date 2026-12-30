'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useNavigate } from '@/components/Site/transitions';
import { PICK_LABELS } from '@/components/Fun/status';
import { GAMES } from './games';
import shared from '@/components/Play/play.module.css';

// "Pick one for me": the bored.com button. The cards light up one after
// another like a shuffle, stop on the pick, and the page goes there.
const STEP_MS = 55;

export default function Surprise() {
  const router = useRouter();
  const navigate = useNavigate();
  const [label, setLabel] = useState(PICK_LABELS[0]);
  const busy = useRef(false);
  useEffect(() => {
    setLabel(PICK_LABELS[Math.floor(Math.random() * PICK_LABELS.length)]);
  }, []);

  const go = (href: string) => (navigate ? navigate(href) : router.push(href));

  const pick = () => {
    if (busy.current) return;
    const g = GAMES[Math.floor(Math.random() * GAMES.length)];
    const href = `/play/${g.slug}`;
    const cards = Array.from(document.querySelectorAll<HTMLElement>('[data-spot]'));
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const target = cards.find((c) => c.querySelector(`a[href^="${href}"]`));
    if (cards.length === 0 || reduced || !target) {
      go(href);
      return;
    }
    busy.current = true;
    // Run the light along the cards, once round and then to the pick.
    const order = [...cards, ...cards.slice(0, cards.indexOf(target) + 1)];
    order.forEach((card, i) => {
      window.setTimeout(() => {
        cards.forEach((c) => delete c.dataset.flash);
        card.dataset.flash = '';
      }, i * STEP_MS);
    });
    window.setTimeout(() => {
      busy.current = false;
      go(href);
    }, order.length * STEP_MS + 220);
  };

  return (
    <button type="button" className={shared.btn} onClick={pick} data-magnet="">
      {label}
    </button>
  );
}
