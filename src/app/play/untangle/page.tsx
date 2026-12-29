import GamePage, { gameMetadata } from '@/components/Play/GamePage';
import shared from '@/components/Play/play.module.css';
import Game from './Game';

export const metadata = gameMetadata('untangle');

export default function Page() {
  return (
    <GamePage
      slug="untangle"
      how={
        <>
          Drag a port until no cable crosses another. On a keyboard, <kbd className={shared.kbd}>Tab</kbd> to a port and
          nudge it with the arrow keys, <kbd className={shared.kbd}>Shift</kbd> for bigger steps. A hint marks one port
          and where it goes, and costs ten seconds.
        </>
      }
    >
      <Game />
    </GamePage>
  );
}
