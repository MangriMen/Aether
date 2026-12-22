import type { QueryClient } from '@tanstack/solid-query';

import type { InstanceDto } from '@/platform/bindings/instance';

import type { Instance } from '../model/instance';

import { instanceKeys } from './instanceQueryKeys';

/** For a handler that must not observe the list: none if it has not been read. */
export const getCachedInstanceIds = (
  queryClient: QueryClient,
): Instance['id'][] =>
  queryClient
    .getQueryData<InstanceDto[]>(instanceKeys.list())
    ?.map((instance) => instance.id) ?? [];

export const invalidateInstanceData = (
  queryClient: QueryClient,
  id: Instance['id'],
) => {
  void queryClient.invalidateQueries({
    queryKey: instanceKeys.list(),
  });
  void queryClient.invalidateQueries({
    queryKey: instanceKeys.get(id),
  });
  void queryClient.invalidateQueries({
    queryKey: instanceKeys.dir(id),
  });
  invalidateInstanceContent(queryClient, id);
};

export const invalidateInstanceContent = (
  queryClient: QueryClient,
  id: Instance['id'],
) => {
  void queryClient.invalidateQueries({
    queryKey: instanceKeys.content(id),
  });
};
