import { useQueryClient } from '@tanstack/solid-query';

import type { InstanceDto } from '@/platform/bindings/instance';

import { instanceKeys } from '@/features/instance';

// The record is written at once; past this the dialog is not held any longer.
const CARD_WAIT_MS = 600;

// The list on the screen is drawn a moment after the answer is stored.
const DRAW_MS = 50;

/**
 * Waits for an instance about to be created to come to the list. Call the returned function
 * before the creation; it resolves with the id, or with nothing if it takes too long.
 */
export const useNewInstanceCard = () => {
  const queryClient = useQueryClient();

  // The cache and not the query: what the screen reads may be held while a mutation goes on.
  const list = () =>
    queryClient.getQueryData<InstanceDto[]>(instanceKeys.list()) ?? [];

  return (name: string): Promise<string | undefined> => {
    const known = new Set(list().map(({ id }) => id));

    return new Promise((resolve) => {
      const done = (id?: string) => {
        clearTimeout(timer);
        unsubscribe();
        resolve(id);
      };

      const timer = setTimeout(done, CARD_WAIT_MS);

      const unsubscribe = queryClient.getQueryCache().subscribe(() => {
        // Until its install starts it is not installed, and stands at the end of the list.
        const found = list().find(
          (instance) =>
            !known.has(instance.id) &&
            instance.name === name &&
            instance.installStage !== 'not_installed',
        );

        if (found) {
          clearTimeout(timer);
          unsubscribe();
          setTimeout(() => done(found.id), DRAW_MS);
        }
      });
    });
  };
};
