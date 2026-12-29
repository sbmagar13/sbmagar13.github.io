import GamePage, { gameMetadata } from '@/components/Play/GamePage';
import Game from './Game';

export const metadata = gameMetadata('bytes');

export default function Page() {
  return (
    <GamePage
      slug="bytes"
      how={
        <>
          Slide the whole grid with the arrow keys, WASD or hjkl, or swipe on the board; two equal sizes merge when
          they meet, and you get one undo per game (press u).
        </>
      }
    >
      <Game />
    </GamePage>
  );
}
