import GamePage, { gameMetadata } from '@/components/Play/GamePage';
import Game from './Game';

export const metadata = gameMetadata('bisect');

export default function Page() {
  return (
    <GamePage
      slug="bisect"
      how={
        <>
          Tap or drag along the track to pick a commit and press Test this commit, or use the arrow keys (Shift moves
          ten, Home and End jump to the edges) or type a commit number, then press Enter. Hatched commits do not
          build: testing one tells you nothing and still counts.
        </>
      }
    >
      <Game />
    </GamePage>
  );
}
