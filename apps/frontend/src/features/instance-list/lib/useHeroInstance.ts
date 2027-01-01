import { createEffect, createMemo } from 'solid-js';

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
  isShown: () => boolean,
  pinnedId: () => string | null | undefined,
) => {
  const { menuId, dialogId, holdMenu, holdDialog } = useHeldIds();

  const hero = createMemo((): Instance | undefined => {
    const list = instances.data() ?? [];
    const heldId = dialogId() ?? menuId();

    return (
      list.find(({ id }) => id === heldId) ??
      pickHeroInstance(list, stampOf, pinnedId())
    );
  });

  // One that is gone is let go of: ids come from names, and a new one may get the same. So is
  // one whose block has left the page with its menu and dialog, which say nothing then.
  createEffect(
    () => {
      const ids = instances.data()?.map(({ id }) => id);
      const isOnPage = isShown();

      return [menuId(), dialogId()].filter(
        (id) =>
          id !== undefined &&
          (!isOnPage || (ids !== undefined && !ids.includes(id))),
      ) as string[];
    },
    (gone) => {
      for (const id of gone) {
        holdMenu(id)(false);
        holdDialog(id)(false);
      }
    },
  );

  return { hero, holdMenu, holdDialog };
};
