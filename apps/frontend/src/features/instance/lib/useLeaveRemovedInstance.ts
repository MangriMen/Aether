import { useNavigate } from '@solidjs/router';

import { dismissDialogsWithoutUrl, useHistoryStep } from '@/shared/dialogs';

import { recordHistory, type KnownHistory } from '../model/recordHistory';
import {
  findEntryToStepTo,
  isHomeAddress,
  type Leaving,
} from '../model/removedInstances';

// A step takes a while, and a second call during it would step once more.
let isStepping = false;

// Which way the last move through the history went.
let lastMove: Exclude<Leaving, 'home'> = 'back';

const noteMove = (isForward: boolean) => {
  lastMove = isForward ? 'forward' : 'back';
};

window.navigation?.addEventListener('currententrychange', (event) => {
  const { from, navigationType } = event as NavigationCurrentEntryChangeEvent;

  noteMove(
    navigationType === 'traverse' &&
      window.navigation!.currentEntry!.index > from.index,
  );
});

// Stands in where there is no Navigation API.
const recordedHistory = window.navigation ? undefined : recordHistory(noteMove);

const knownHistory = (): KnownHistory | undefined => {
  const navigationApi = window.navigation;

  return navigationApi
    ? {
        entries: navigationApi.entries().map((entry) => new URL(entry.url!)),
        index: navigationApi.currentEntry!.index,
      }
    : recordedHistory?.();
};

/**
 * Leaves the address of a deleted instance: `toHome` for one deleted while on screen, otherwise
 * for one that Back or Forward has come to.
 */
export const useLeaveRemovedInstance = () => {
  const navigate = useNavigate();
  const step = useHistoryStep();

  return (toHome: boolean) => {
    // With nothing known of the entries, only the current one is replaced.
    const history = knownHistory();

    if (
      isStepping ||
      (history && isHomeAddress(history.entries[history.index]!))
    ) {
      return;
    }

    const target =
      history &&
      findEntryToStepTo(
        history.entries,
        history.index,
        toHome ? 'home' : lastMove,
      );

    if (target === undefined) {
      void navigate('/', { replace: true });
      return;
    }

    isStepping = true;
    window.addEventListener('popstate', () => (isStepping = false), {
      once: true,
    });
    dismissDialogsWithoutUrl();
    step(target - history!.index);
  };
};
