import type { QueryClient } from '@tanstack/solid-query';

import type { InstanceDto } from '@/platform/bindings/instance';

import type { Instance } from '../model/instance';

import { INSTANCE_QUERY_KEYS } from './instanceQueryKeys';

/** For a handler that must not observe the list: none if it has not been read. */
export const getCachedInstanceIds = (
  queryClient: QueryClient,
): Instance['id'][] =>
  queryClient
    .getQueryData<InstanceDto[]>(INSTANCE_QUERY_KEYS.LIST())
    ?.map((instance) => instance.id) ?? [];

export const invalidateInstanceData = (
  queryClient: QueryClient,
  id: Instance['id'],
) => {
  void queryClient.invalidateQueries({
    queryKey: INSTANCE_QUERY_KEYS.LIST(),
  });
  void queryClient.invalidateQueries({
    queryKey: INSTANCE_QUERY_KEYS.GET(id),
  });
  void queryClient.invalidateQueries({
    queryKey: INSTANCE_QUERY_KEYS.DIR(id),
  });
  invalidateInstanceContent(queryClient, id);
};

export const invalidateInstanceContent = (
  queryClient: QueryClient,
  id: Instance['id'],
) => {
  void queryClient.invalidateQueries({
    queryKey: INSTANCE_QUERY_KEYS.CONTENT(id),
  });
};
