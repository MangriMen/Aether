import type {
  InvalidateQueryFilters,
  QueryClient,
} from '@tanstack/solid-query';

/**
 * Invalidates for a change that may be newer than a read already on its way. A first load in
 * flight is joined, not restarted, and its answer then counts as fresh: such a query is read once
 * more. It is not called off, which would fail whoever waits for it.
 */
export const invalidateAnew = async (
  queryClient: QueryClient,
  filters: InvalidateQueryFilters,
) => {
  const firstLoads = new Set(
    queryClient
      .getQueryCache()
      .findAll(filters)
      .filter(
        ({ state }) =>
          state.data === undefined && state.fetchStatus === 'fetching',
      ),
  );

  await queryClient.invalidateQueries(filters);

  if (firstLoads.size > 0) {
    await queryClient.invalidateQueries({
      predicate: (query) => firstLoads.has(query),
    });
  }
};
