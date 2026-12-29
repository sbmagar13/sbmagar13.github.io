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
          Enter once the line is full, moves you on. Esc restarts. Five lines make a runbook, or take the 30 second
          sprint.
        </>
      }
    >
      <Game />
    </GamePage>
  );
}
