import GamePage, { gameMetadata } from '@/components/Play/GamePage';
import Game from './Game';

export const metadata = gameMetadata('lights');

export default function Page() {
  return (
    <GamePage
      slug="lights"
      how={
        <>
          Press an LED and it flips along with its four neighbours. Get the whole rack dark in as few presses as you
          can; par is the shortest way. Tap or click, or move with the arrow keys and press Enter. Stuck, press h for a
          hint. The ladder climbs from a 3 by 3 to a 7 by 7.
        </>
      }
    >
      <Game />
    </GamePage>
  );
}
