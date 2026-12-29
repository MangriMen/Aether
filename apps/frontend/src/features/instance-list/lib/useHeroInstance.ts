import { createMemo } from 'solid-js';

import type { Instance, useInstances } from '@/features/instance';

import type { StampOf } from '../model/instanceOrder';

import { pickHeroInstance } from '../model/heroInstance';
import { useHeldIds } from './useHeldIds';

/**
 * The instance of the block at the top. While its menu or the question of a removal is open it
 * stays the same one: the answer is about the instance that was asked about.
 */
export const useHeroInstance = (
  instances: ReturnType<typeof useInstances>,
  stampOf: StampOf,
) => {
  const { menuId, dialogId, holdMenu, holdDialog } = useHeldIds();

  const hero = createMemo((): Instance | undefined => {
    const list = instances.data() ?? [];
    const heldId = dialogId() ?? menuId();

    return (
      list.find(({ id }) => id === heldId) ?? pickHeroInstance(list, stampOf)
    );
  });

  return { hero, holdMenu, holdDialog };
};
