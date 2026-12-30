import { useNavigate } from '@solidjs/router';

import { dismissDialogsWithoutUrl, useHistoryStep } from '@/shared/dialogs';

import {
  findEntryToStepTo,
  isHomeAddress,
  type Leaving,
} from '../model/removedInstances';

// A step takes a while, and a second call during it would step once more.
let isStepping = false;

// Which way the last move through the history went.
let lastMove: Exclude<Leaving, 'home'> = 'back';

window.navigation?.addEventListener('currententrychange', (event) => {
  const { from, navigationType } = event as NavigationCurrentEntryChangeEvent;
  const isForward =
    navigationType === 'traverse' &&
    window.navigation!.currentEntry!.index > from.index;

  lastMove = isForward ? 'forward' : 'back';
});

/**
 * Leaves the address of a deleted instance: `toHome` for one deleted while on screen, otherwise
 * for one that Back or Forward has come to.
 */
export const useLeaveRemovedInstance = () => {
  const navigate = useNavigate();
  const step = useHistoryStep();

  return (toHome: boolean) => {
    const navigationApi = window.navigation;
    const index = navigationApi?.currentEntry?.index;
    // Without the Navigation API the entries are not known: only the current one is replaced.
    const entries = navigationApi
      ?.entries()
      .map((entry) => new URL(entry.url!));

    if (isStepping || (entries && isHomeAddress(entries[index!]!))) {
      return;
    }

    const target =
      entries && findEntryToStepTo(entries, index!, toHome ? 'home' : lastMove);

    if (target === undefined) {
      void navigate('/', { replace: true });
      return;
    }

    isStepping = true;
    window.addEventListener('popstate', () => (isStepping = false), {
      once: true,
    });
    dismissDialogsWithoutUrl();
    step(target - index!);
  };
};
