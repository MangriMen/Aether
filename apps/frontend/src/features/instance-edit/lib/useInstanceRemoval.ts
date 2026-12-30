import { createSignal } from 'solid-js';

import {
  useInstanceActions,
  useRunningInstancesContext,
  type Instance,
} from '@/features/instance';
import { logError } from '@/shared/log';

import { getRemovalReason } from '../model/removalReason';

/** The deletion of an instance from its settings: asked about first, refused while it is busy. */
export const useInstanceRemoval = (instance: () => Instance) => {
  const [, { get }] = useRunningInstancesContext();
  const { remove } = useInstanceActions();
  const [isAsking, setIsAsking] = createSignal(false);

  const reason = () =>
    getRemovalReason(instance().installStage, get(instance().id));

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
