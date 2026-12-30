import { useNavigate } from '@solidjs/router';
import { createSignal, type Accessor } from 'solid-js';

import {
  useRemoveBrokenInstance,
  useRevealInExplorer,
  type BrokenInstance,
} from '@/features/instance';
import { isNil } from '@/shared/utils';

/** What the page of a damaged instance can do with it: show its folder, or delete it. */
export const useBrokenInstanceActions = (
  instance: Accessor<BrokenInstance>,
) => {
  const navigate = useNavigate();

  const [isAsking, setIsAsking] = createSignal(false);

  const { mutate: removeBroken } = useRemoveBrokenInstance();
  const { mutate: revealInExplorer } = useRevealInExplorer();

  const openFolder = () => {
    const dir = instance().dir;

    if (!isNil(dir)) {
      void revealInExplorer({ path: dir });
    }
  };

  const remove = () =>
    removeBroken(instance().id).then(
      () => {
        setIsAsking(false);
        void navigate('/', { replace: true });
      },
      // The dialog stays open; the mutation shows the error.
      () => {},
    );

  return { isAsking, setIsAsking, openFolder, remove };
};
