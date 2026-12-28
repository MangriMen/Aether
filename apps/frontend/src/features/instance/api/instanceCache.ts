import type { QueryClient } from '@tanstack/solid-query';

import type { InstanceDto } from '@/platform/bindings/instance';

import { instanceCommands } from '@/platform/ipc';
import { invalidateAnew } from '@/shared/query';

import type { Instance } from '../model/instance';

import { instanceKeys } from './instanceQueryKeys';

export const instanceQueries = {
  dir: (id: Instance['id']) => ({
    queryKey: instanceKeys.dir(id),
    queryFn: () => instanceCommands.getDir(id),
  }),
} as const;

export const instanceCache = {
  getData: {
    /** For a handler that must not observe the list: none if it has not been read. */
    ids: (queryClient: QueryClient): Instance['id'][] =>
      queryClient
        .getQueryData<InstanceDto[]>(instanceKeys.list())
        ?.map((instance) => instance.id) ?? [],
  },
  invalidate: {
    data: (queryClient: QueryClient, id: Instance['id']) => {
      instanceCache.invalidate.list(queryClient);
      // The folder is under `get(id)`.
      void invalidateAnew(queryClient, { queryKey: instanceKeys.get(id) });
      void instanceCache.invalidate.content(queryClient, id);
    },
    /** Resolves once the contents on screen are read again. */
    content: async (queryClient: QueryClient, id: Instance['id']) => {
      const filter = { queryKey: instanceKeys.content(id) };

      // A first read in flight would be taken for the answer: invalidation alone waits for it.
      await queryClient.cancelQueries(filter);
      await queryClient.invalidateQueries(filter);
    },
    list: (queryClient: QueryClient) => {
      void invalidateAnew(queryClient, { queryKey: instanceKeys.list() });
    },
  },
} as const;
