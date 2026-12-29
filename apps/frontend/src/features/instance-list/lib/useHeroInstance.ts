import { createMemo, createSignal } from 'solid-js';

import type { Instance, useInstances } from '@/features/instance';

import type { PlayStamp } from '../model/instanceOrder';

import { pickHeroInstance } from '../model/heroInstance';

/**
 * The instance of the block at the top. While its menu or the question of a removal is open it
 * stays the same one: the answer is about the instance that was asked about.
 */
export const useHeroInstance = (
  instances: ReturnType<typeof useInstances>,
  stampOf: (instance: Instance) => PlayStamp,
) => {
  const [menuId, setMenuId] = createSignal<string>();
  const [dialogId, setDialogId] = createSignal<string>();

  const hero = createMemo(() => {
    const list = instances.data() ?? [];
    const heldId = dialogId() ?? menuId();

    return (
      list.find(({ id }) => id === heldId) ?? pickHeroInstance(list, stampOf)
    );
  });

  return {
    hero,
    holdMenu: (id: string) => (isOpen: boolean) =>
      setMenuId(isOpen ? id : undefined),
    holdDialog: (id: string) => (isOpen: boolean) =>
      setDialogId(isOpen ? id : undefined),
  };
};
