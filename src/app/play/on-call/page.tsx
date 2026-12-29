import GamePage, { gameMetadata } from '@/components/Play/GamePage';
import Game from './Game';

export const metadata = gameMetadata('on-call');

export default function Page() {
  return (
    <GamePage
      slug="on-call"
      how={
        <>
          Tap a card that says firing before its line runs out. Leave the flapping, resolved, staging, and duplicate
          ones alone (they go away by themselves). The night gets busier the longer you last, and the end card tells
          you what each alert meant.
        </>
      }
    >
      <Game />
    </GamePage>
  );
}
