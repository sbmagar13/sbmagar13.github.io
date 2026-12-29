import GamePage, { gameMetadata } from '@/components/Play/GamePage';
import Game from './Game';

export const metadata = gameMetadata('queue');

export default function Page() {
  return (
    <GamePage
      slug="queue"
      how={
        <>
          The line across the board is one minute of traffic. Each worker serves about 20 requests a second and costs
          a credit a second; a new one takes 3 s to warm up, removing one is instant. Keep the p95 wait under 500 ms
          for as much of the minute as you can, for as few credits as you can. Press + and - or the arrow keys, or tap
          the buttons. The line under the board reads the situation as it goes.
        </>
      }
    >
      <Game />
    </GamePage>
  );
}
