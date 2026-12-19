type LoadedQuery<T> = {
  readonly isSuccess: boolean;
  readonly isRefetchError: boolean;
  readonly data: T | undefined;
};

/**
 * The data of a query that has loaded, kept through a failed refetch. The status is read first, so
 * the data of a query that has none (still loading, disabled, failed) is never asked for: outside
 * a loading boundary that read would wait or throw.
 */
export const loadedData = <T>(query: LoadedQuery<T>): T | undefined =>
  query.isSuccess || query.isRefetchError ? query.data : undefined;
