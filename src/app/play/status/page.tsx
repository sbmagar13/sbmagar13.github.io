import GamePage, { gameMetadata } from '@/components/Play/GamePage';
import Game from './Game';

export const metadata = gameMetadata('status');

export default function Page() {
  return (
    <GamePage
      slug="status"
      how={
        <>
          Read the situation and pick the status code it ends in, from four options or typed from memory. On a
          keyboard, 1 to 4 answer, digits fill the field, and Enter moves on.
        </>
      }
    >
      <Game />
    </GamePage>
  );
}
