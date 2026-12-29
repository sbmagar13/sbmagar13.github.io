import GamePage, { gameMetadata } from '@/components/Play/GamePage';
import shared from '@/components/Play/play.module.css';
import Game from './Game';

export const metadata = gameMetadata('cron');

export default function Page() {
  return (
    <GamePage
      slug="cron"
      wide
      how={
        <>
          Tap a cell to place a hit, drag across cells to paint a run. Every row reads as a cron line: the first
          field is the step (0 to 15), the other four are just stars. The line under the grid says what the row you
          are on means. The second tab sets three cron lines a day for you to match by hand.{' '}
          <kbd className={shared.kbd}>Space</kbd> plays and stops, arrow keys move around the grid,{' '}
          <kbd className={shared.kbd}>Enter</kbd> toggles a cell.
        </>
      }
    >
      <Game />
    </GamePage>
  );
}
