import { useQueryClient } from '@tanstack/solid-query';

import type { InstanceDto } from '@/platform/bindings/instance';

import { instanceCommands } from '@/platform/ipc';

import type { Instance } from '../model/instance';

import { instanceKeys } from './instanceQueryKeys';

/**
 * For a message about an instance: its name, or its id when the list does not tell. Asks the cache
 * at the time of the message and watches nothing: every instance card holds hooks that use it.
 */
export const useInstanceName = () => {
  const queryClient = useQueryClient();

  return async (id: Instance['id']): Promise<string> => {
    const instances = await queryClient
      .query({
        queryKey: instanceKeys.list(),
        queryFn: instanceCommands.list,
      })
      // An old list still knows the names when it cannot be read again.
      .catch(() =>
        queryClient.getQueryData<InstanceDto[]>(instanceKeys.list()),
      );

    return instances?.find((instance) => instance.id === id)?.name ?? id;
  };
};
