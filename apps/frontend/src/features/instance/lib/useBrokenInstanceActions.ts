import { createSignal, type Accessor } from 'solid-js';

import { isNil } from '@/shared/utils';

import type { BrokenInstance } from '../model/brokenInstance';

import { useRemoveBrokenInstance } from '../api/instanceQueries';
import { useRevealInExplorer } from '../api/revealInExplorer';
import { useRemovalQueueContext } from '../model/removalQueueContext';

/** What can be done with a damaged instance: show its folder, or delete it after asking. */
export const useBrokenInstanceActions = (
  instance: Accessor<BrokenInstance>,
  onRemoved?: () => void,
) => {
  const [isAsking, setIsAsking] = createSignal(false);

  const { mutate: removeBroken } = useRemoveBrokenInstance();
  const { mutate: revealInExplorer } = useRevealInExplorer();

  const openFolder = () => {
    const dir = instance().dir;

    if (!isNil(dir)) {
      void revealInExplorer({ path: dir });
    }
  };

  const queue = useRemovalQueueContext();

  const remove = async () => {
    // It waits in a removal of several, which is the one to remove it.
    if (queue.isPending(instance().id)) {
      setIsAsking(false);
      return;
    }

    await removeBroken(instance().id).then(
      () => {
        setIsAsking(false);
        onRemoved?.();
      },
      // The dialog stays open; the mutation shows the error.
      () => {},
    );
  };

  return { isAsking, setIsAsking, openFolder, remove };
};
