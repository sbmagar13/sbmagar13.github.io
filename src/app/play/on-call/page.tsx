import GamePage, { gameMetadata } from '@/components/Play/GamePage';
import shared from '@/components/Play/play.module.css';
import Game from './Game';

export const metadata = gameMetadata('on-call');

export default function Page() {
  return (
    <GamePage
      slug="on-call"
      how={
        <>
          Tap a card that says firing before its line runs out. Leave flapping, resolved, and staging alone (they go
          away by themselves). Keys <kbd className={shared.kbd}>1</kbd> to <kbd className={shared.kbd}>4</kbd>{' '}
          acknowledge by slot, <kbd className={shared.kbd}>Space</kbd> starts, <kbd className={shared.kbd}>Esc</kbd>{' '}
          pauses.
        </>
      }
    >
      <Game />
    </GamePage>
  );
}
