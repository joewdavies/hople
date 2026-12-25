import { GameStatus } from '@joewdavies/minigame-kit';
import { useEffect, useRef } from 'react';

type GoatCounter = {
  count?: (options: { path: string; event: boolean }) => void;
};

/** A GoatCounter event; does nothing where the script is blocked or absent. */
export function sendGoatEvent(path: string) {
  (window as unknown as { goatcounter?: GoatCounter }).goatcounter?.count?.({
    path,
    event: true,
  });
}

/** Counts a game won (with the cities typed) or lost, as it ends in this visit. */
export function useGameEvents(status: GameStatus, guessCount: number) {
  const before = useRef(status);
  useEffect(() => {
    if (before.current === GameStatus.Playing) {
      if (status === GameStatus.Won) sendGoatEvent(`won-${guessCount}`);
      else if (status === GameStatus.Lost) sendGoatEvent('failed');
    }
    before.current = status;
  }, [status, guessCount]);
}
