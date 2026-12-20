type EnabledQuery = { readonly isEnabled: boolean };

type FetchingQuery = EnabledQuery & { readonly isFetching: boolean };
type LoadingQuery = EnabledQuery & { readonly isLoading: boolean };

/**
 * Whether the query is fetching. `isFetching` and `isLoading` read the data of the query too, and
 * a disabled query that has none never produces it: the read would wait for ever and keep the
 * nearest loading boundary on its fallback. The query is asked only when it is enabled.
 */
export const isQueryFetching = (query: FetchingQuery): boolean =>
  query.isEnabled && query.isFetching;

/** Whether the query is loading its first data; see {@link isQueryFetching} for why it is guarded. */
export const isQueryLoading = (query: LoadingQuery): boolean =>
  query.isEnabled && query.isLoading;
