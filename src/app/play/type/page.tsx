import GamePage, { gameMetadata } from '@/components/Play/GamePage';
import Game from './Game';

export const metadata = gameMetadata('type');

export default function Page() {
  return (
    <GamePage
      slug="type"
      how={
        <>
          Type the line on the board. A wrong character stays marked until you backspace it; the last character, or
          Enter once the line is full, moves you on. Each command tells you what it does once you have typed it. Five
          lines make today&rsquo;s runbook, thirty seconds make a sprint, and an incident is a scripted recovery with
          the clock running.
        </>
      }
    >
      <Game />
    </GamePage>
  );
}
