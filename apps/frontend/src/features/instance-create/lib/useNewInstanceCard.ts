import { createEffect } from 'solid-js';

import { useInstances } from '@/features/instance';

// The record is written at once; past this the dialog is not held any longer.
const CARD_WAIT_MS = 600;

/**
 * Waits for an instance about to be created to come to the list. Call the returned function
 * before the creation; it resolves with the id, or with nothing if it takes too long.
 */
export const useNewInstanceCard = () => {
  const instances = useInstances();

  // Plain, not a signal: a write beside a mutation is held until the mutation ends.
  let check: (() => void) | undefined;

  createEffect(
    () => instances.data(),
    () => check?.(),
  );

  return (name: string): Promise<string | undefined> => {
    const known = new Set(instances.data()?.map(({ id }) => id));

    return new Promise((resolve) => {
      const done = (id?: string) => {
        clearTimeout(timer);
        check = undefined;
        resolve(id);
      };

      const timer = setTimeout(done, CARD_WAIT_MS);

      check = () => {
        // Until its install starts it is not installed, and stands at the end of the list.
        const found = instances
          .data()
          ?.find(
            (instance) =>
              !known.has(instance.id) &&
              instance.name === name &&
              instance.installStage !== 'not_installed',
          );

        if (found) {
          done(found.id);
        }
      };
    });
  };
};
