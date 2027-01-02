import { createSignal } from 'solid-js';

import { useInstanceActions, type Instance } from '@/features/instance';
import { logError } from '@/shared/log';

/** The deletion of an instance from its settings: asked about first, refused while it is busy. */
export const useInstanceRemoval = (instance: () => Instance) => {
  const { remove, removalBlock } = useInstanceActions();
  const [isAsking, setIsAsking] = createSignal(false);

  const reason = () => removalBlock(instance());

  return {
    reason,
    isAsking,
    setIsAsking,
    confirm: () => {
      setIsAsking(false);

      // It may have got busy while the question was open; the reason is on screen then.
      if (!reason()) {
        void remove(instance()).catch(logError);
      }
    },
  };
};
