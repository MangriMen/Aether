import { useNavigate } from '@solidjs/router';

import { dismissDialogsWithoutUrl, useStepBack } from '@/shared/dialogs';

import {
  findEntryToStepBackTo,
  isHomeAddress,
} from '../model/removedInstances';

// A step back takes a while, and a second call during it would step once more.
let isStepping = false;

/**
 * Leaves the address of a deleted instance: `toHome` for one deleted while on screen, otherwise
 * for one that Back or Forward has come to.
 */
export const useLeaveRemovedInstance = () => {
  const navigate = useNavigate();
  const stepBack = useStepBack();

  return (toHome: boolean) => {
    const history = window.navigation;
    const index = history?.currentEntry?.index;
    // Without the Navigation API the entries are not known: only the current one is replaced.
    const entries = history?.entries().map((entry) => new URL(entry.url!));

    if (isStepping || (entries && isHomeAddress(entries[index!]!))) {
      return;
    }

    const target = entries && findEntryToStepBackTo(entries, index!, toHome);

    if (target === undefined) {
      void navigate('/', { replace: true });
      return;
    }

    isStepping = true;
    window.addEventListener('popstate', () => (isStepping = false), {
      once: true,
    });
    dismissDialogsWithoutUrl();
    stepBack(target - index!);
  };
};
