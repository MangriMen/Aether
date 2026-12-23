import type { QueryClient, QueryKey } from '@tanstack/solid-query';

import { javaKeys } from './javaQueryKeys';

// A first load in flight is joined, not restarted, and its answer then counts as fresh
// although it may be older than what made it stale: such a query is read once more.
const invalidate = async (queryClient: QueryClient, queryKey: QueryKey) => {
  const isFirstLoad =
    queryClient.isFetching({
      queryKey,
      predicate: (query) => query.state.data === undefined,
    }) > 0;

  await queryClient.invalidateQueries({ queryKey });

  if (isFirstLoad) {
    await queryClient.invalidateQueries({ queryKey });
  }
};

export const javaCache = {
  invalidate: {
    list: (queryClient: QueryClient) =>
      invalidate(queryClient, javaKeys.list()),
    activeInstallations: (queryClient: QueryClient) =>
      invalidate(queryClient, javaKeys.activeInstallations()),
  },
};
