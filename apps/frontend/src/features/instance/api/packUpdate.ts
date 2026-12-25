import { skipToken } from '@tanstack/solid-query';
import { type Accessor } from 'solid-js';

import { instanceCommands } from '@/platform/ipc';
import { useAnsweredQuery } from '@/shared/query';

import type { Instance } from '../model/instance';

import { isInstalled } from '../model/installStage';
import { instanceKeys } from './instanceQueryKeys';

/**
 * What an update of the instance's pack would install. Not asked of an instance that is not
 * installed: the version it records may never have been delivered.
 */
export const usePackUpdate = (instance: Accessor<Instance>) => {
  const canAsk = () =>
    Boolean(instance().packInfo) && isInstalled(instance().installStage);

  const check = useAnsweredQuery(() => {
    const { id, packInfo } = instance();
    const enabled = canAsk();

    return {
      queryKey: instanceKeys.packUpdate(id, packInfo),
      queryFn: enabled ? () => instanceCommands.checkPackUpdate(id) : skipToken,
      enabled,
    };
  });

  // A cached answer outlives the stage it was asked in.
  return {
    data: () => (canAsk() ? check.data() : undefined),
    isFailed: () => canAsk() && check.isFailed(),
    isPending: () => canAsk() && !check.data() && !check.isFailed(),
    refetch: check.refetch,
  };
};
