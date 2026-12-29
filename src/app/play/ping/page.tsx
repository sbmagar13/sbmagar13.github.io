import GamePage, { gameMetadata } from '@/components/Play/GamePage';
import Game from './Game';

export const metadata = gameMetadata('ping');

export default function Page() {
  return (
    <GamePage
      slug="ping"
      how={
        <>
          Slide to a guess, or use the arrow keys with - and + for single milliseconds. Enter locks it in, Enter
          again moves on. Five pairs a day, the same for everyone, then one more measured from your own browser.
        </>
      }
    >
      <Game />
    </GamePage>
  );
}
