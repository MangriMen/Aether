import { createEffect, type Accessor } from 'solid-js';

import { getFinishedRoots, type ProgressIndex } from '../model/progressTree';

/**
 * Calls `onNewWork` when a bar comes while nothing was running, and `onEmpty` when no bars are
 * left. Finished bars stay until the user clears them, so they do not count as running.
 */
export const useProgressMenuShowActions = (
  index: Accessor<ProgressIndex>,
  onEmpty: () => void,
  onNewWork: () => void,
) => {
  createEffect(
    () => {
      const current = index();

      return {
        ids: current.roots.map((root) => root.progressBarId),
        isBusy: getFinishedRoots(current).length < current.roots.length,
      };
    },
    // The first run has no previous value: nothing was running and every bar is new.
    (current, previous) => {
      if (!current.ids.length) {
        onEmpty();
      } else if (
        !previous?.isBusy &&
        current.ids.some((id) => !previous?.ids.includes(id))
      ) {
        onNewWork();
      }
    },
  );
};
