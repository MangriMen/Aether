import { createEffect, createMemo } from 'solid-js';

import { useInstance, type Instance } from '@/features/instance';

/**
 * The instance the settings are of. A deleted one stays on screen while the window goes, so
 * that it never says the instance is not found, and `onRemoved` asks the window to go.
 */
export const useShownInstance = (
  id: () => Instance['id'] | undefined,
  onRemoved: () => void,
) => {
  const instance = useInstance(id);

  const shown = createMemo<Instance | undefined>(
    (previous) =>
      instance.data() ?? (previous?.id === id() ? previous : undefined),
  );

  createEffect(
    () => instance.isNotFound() && shown() !== undefined,
    (isRemoved) => {
      if (isRemoved) {
        onRemoved();
      }
    },
  );

  return { ...instance, data: shown };
};
