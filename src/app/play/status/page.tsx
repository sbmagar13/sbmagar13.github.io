import GamePage, { gameMetadata } from '@/components/Play/GamePage';
import Game from './Game';

export const metadata = gameMetadata('status');

export default function Page() {
  return (
    <GamePage
      slug="status"
      how={
        <>
          Read the situation and tap the status code it ends in; on a keyboard, 1 to 4 answer and Enter or Space
          moves on.
        </>
      }
    >
      <Game />
    </GamePage>
  );
}
