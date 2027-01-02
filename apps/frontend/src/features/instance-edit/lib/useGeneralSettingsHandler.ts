import type { Accessor } from 'solid-js';

import { createMemo } from 'solid-js';

import type { Instance, EditInstanceIcon } from '@/features/instance';

import { getSeedFromId, rollSeed } from '@/features/world';
import { noop } from '@/shared/utils';

import type { InstanceSettingsTabProps } from '../model/instanceSettingsTabProps';

import { instanceToGeneralSettingsValues } from '../model/instanceSettingsConverter';

export interface UseGeneralSettingsHandler {
  instance: Accessor<Instance>;
  editInstance: InstanceSettingsTabProps['editInstance'];
  editInstanceIcon: (editInstanceIcon: EditInstanceIcon) => Promise<unknown>;
}

export const useGeneralSettingsHandler = ({
  instance,
  editInstance,
  editInstanceIcon,
}: UseGeneralSettingsHandler) => {
  const initialValues = createMemo(() =>
    instanceToGeneralSettingsValues(instance()),
  );

  // The form handles a failed rename: it puts the stored name back.
  const onRename = (name: string) =>
    editInstance({ id: instance().id, edit: { name } });

  const onIconChange = (iconPath: string | null) =>
    editInstanceIcon({ instanceId: instance().id, iconPath });

  let isRolling = false;

  const onRollCube = () => {
    // One write at a time: two could reach the core out of order.
    if (isRolling) {
      return;
    }

    isRolling = true;

    const { id, cubeSeed } = instance();

    void editInstanceIcon({
      instanceId: id,
      cubeSeed: rollSeed(cubeSeed ?? getSeedFromId(id)),
    })
      // The mutation tells the failure itself.
      .catch(noop)
      .finally(() => {
        isRolling = false;
      });
  };

  return { initialValues, onRename, onIconChange, onRollCube };
};
