import { createEffect, createSignal, type Accessor } from 'solid-js';

/** How long the line of a finished task stays before it folds into the icon. */
export const FINISHED_LINE_MS = 5000;

/**
 * True once `lineKey` has stayed the same for `FINISHED_LINE_MS`; any change of it restarts the
 * line. `null` while nothing has ended.
 */
export const useFinishedCollapse = (
  lineKey: Accessor<string | null>,
): Accessor<boolean> => {
  const [isElapsed, setIsElapsed] = createSignal(false);

  createEffect(lineKey, (key) => {
    setIsElapsed(false);

    if (!key) {
      return;
    }

    const timer = setTimeout(() => setIsElapsed(true), FINISHED_LINE_MS);

    return () => clearTimeout(timer);
  });

  return () => lineKey() !== null && isElapsed();
};
