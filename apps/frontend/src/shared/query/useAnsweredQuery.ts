import {
  replaceEqualDeep,
  useQuery,
  type DefaultError,
  type QueryKey,
  type UndefinedInitialDataOptions,
  type UseQueryResult,
} from '@tanstack/solid-query';
import { createMemo, latest, type Accessor } from 'solid-js';

/**
 * A plain copy of query data, read field by field. The data is a live store that an answer or a
 * `setQueryData` changes in place: a `snapshot` misses such a change, and a field of the store
 * read in an effect during a refetch throws. JSON-shaped data only (as IPC answers): a `Date`,
 * a `Map` or a class instance would come out as a plain object.
 */
const deepPlain = <T>(value: T): T => {
  if (Array.isArray(value)) {
    return value.map(deepPlain) as T;
  }

  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, field]) => [key, deepPlain(field)]),
    ) as T;
  }

  return value;
};

/**
 * The data of a query as a status read with no boundary: `undefined` until the query has
 * answered, so the read neither suspends nor throws (a failed first load stays silent), and the
 * answer once there is one, kept through a refetch and its failure. A plain copy, not the live
 * store: parts that did not change keep their identity.
 */
export const answeredData = <T>(
  query: Pick<UseQueryResult<T>, 'data' | 'isSuccess' | 'isRefetchError'>,
): Accessor<T | undefined> =>
  createMemo<T | undefined>((prev) =>
    query.isSuccess || query.isRefetchError
      ? replaceEqualDeep(
          prev,
          latest(() => deepPlain(query.data as T)),
        )
      : undefined,
  );

/**
 * A query for a status always on screen, with no `<Loading>` or `<Errored>` of its own: `data`
 * is {@link answeredData}, `query` the solid-query 6 query for its flags and `refetch`.
 * - A disabled query with nothing cached gives `undefined` and waits for nothing; one that
 *   only reads the cache (`enabled: false`) sees `setQueryData` and `fetchQuery`.
 * - `removeQueries` does not take the answer away: the observer keeps the last one.
 * - Whether it is fetching, for a query that can be disabled: `query.fetchStatus`. Its
 *   `isFetching` and `isLoading` stay `true` after the key moves to a disabled one with nothing
 *   cached.
 */
export const useAnsweredQuery = <
  TQueryFnData = unknown,
  TError = DefaultError,
  TData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
>(
  options: UndefinedInitialDataOptions<TQueryFnData, TError, TData, TQueryKey>,
) => {
  const query = useQuery(options);

  return { query, data: answeredData(query) };
};
