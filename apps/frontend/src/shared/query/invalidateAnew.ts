import type {
  InvalidateQueryFilters,
  QueryClient,
} from '@tanstack/solid-query';

/**
 * Invalidates for a change that may be newer than a read already on its way. Such a read is not
 * restarted when it is a first load, or when nobody observes the query, and its answer then counts
 * as fresh: the query is invalidated again once it lands. It is not called off, which would fail
 * whoever waits for it.
 */
export const invalidateAnew = async (
  queryClient: QueryClient,
  filters: InvalidateQueryFilters,
) => {
  const joined = queryClient
    .getQueryCache()
    .findAll(filters)
    .filter(
      (query) =>
        query.state.fetchStatus === 'fetching' &&
        (query.state.data === undefined || !query.isActive()),
    );

  // Each on its own: one of them is not kept waiting by the slowest match.
  await Promise.all([
    queryClient.invalidateQueries(filters),
    ...joined.map(async (query) => {
      // A failed read is invalidated like any other.
      await query.promise?.catch(() => undefined);
      await queryClient.invalidateQueries({
        predicate: (other) => other === query,
      });
    }),
  ]);
};
