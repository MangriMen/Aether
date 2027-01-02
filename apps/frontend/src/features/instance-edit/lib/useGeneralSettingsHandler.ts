import type { Accessor } from 'solid-js';

import { createMemo } from 'solid-js';

import {
  getCubeSeed,
  type Instance,
  type EditInstanceIcon,
} from '@/features/instance';
import { rollSeed } from '@/features/world';
import { noop, singleFlight } from '@/shared/utils';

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

  // One write at a time: two could reach the core out of order.
  const onRollCube = singleFlight(async () => {
    const { id, cubeSeed } = instance();

    await editInstanceIcon({
      instanceId: id,
      cubeSeed: rollSeed(getCubeSeed({ id, cubeSeed })),
    })
      // The mutation tells the failure itself.
      .catch(noop);
  });

  return { initialValues, onRename, onIconChange, onRollCube };
};
