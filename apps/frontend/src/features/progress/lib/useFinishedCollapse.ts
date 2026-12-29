import { createEffect, createSignal, type Accessor } from 'solid-js';

/** How long the line of a finished task stays before it folds into the icon. */
export const FINISHED_LINE_MS = 5000;

/** True once `finished` has named the same end for `FINISHED_LINE_MS`. */
export const useFinishedCollapse = (
  finished: Accessor<'done' | 'cancelled' | null>,
): Accessor<boolean> => {
  const [isElapsed, setIsElapsed] = createSignal(false);

  createEffect(finished, (end) => {
    setIsElapsed(false);

    if (!end) {
      return;
    }

    const timer = setTimeout(() => setIsElapsed(true), FINISHED_LINE_MS);

    return () => clearTimeout(timer);
  });

  return () => finished() !== null && isElapsed();
};
