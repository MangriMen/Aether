import {
  replaceEqualDeep,
  useQuery,
  useQueryClient,
  type DefaultError,
  type QueryKey,
  type UndefinedInitialDataOptions,
} from '@tanstack/solid-query';
import { createMemo, createSignal, onCleanup, type Accessor } from 'solid-js';

/**
 * A query for a status always on screen, with no `<Loading>` or `<Errored>` of its own.
 *
 * `data`, `isFetching` and `isLoading` are read from the query cache, so reading them never
 * suspends, throws or holds another part of the screen until a fetch is over. `query` is the
 * solid-query 6 query, for `refetch` and the flags of a settled answer (`isError`,
 * `isSuccess`, `fetchStatus`). Do not read its `data`; its `isFetching` and `isLoading` wait
 * forever for a disabled query with nothing cached.
 *
 * - `data` is `undefined` until the current key has an answer (a failed first load stays
 *   silent), then the answer, kept through a refetch and its failure. It is the cached object
 *   itself (after `select`), with the identity of the parts that did not change: do not mutate.
 * - A disabled query waits for nothing; one that only reads the cache (`enabled: false`) sees
 *   `setQueryData` and `fetchQuery`.
 * - `removeQueries` does not take the answer away while the key stays.
 */
export const useAnsweredQuery = <
  TQueryFnData = unknown,
  TError = DefaultError,
  TData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
>(
  options: Accessor<
    ReturnType<
      UndefinedInitialDataOptions<TQueryFnData, TError, TData, TQueryKey>
    >
  >,
) => {
  const client = useQueryClient();
  const query = useQuery(options);

  const resolved = createMemo(() => client.defaultQueryOptions(options()));
  // Counts the changes of the cache entry: its state is not reactive by itself.
  const [version, setVersion] = createSignal(0, { ownedWrite: true });
  let observedHash: string | undefined;

  onCleanup(
    client.getQueryCache().subscribe((event) => {
      if (event.query.queryHash === observedHash) {
        setVersion((count) => count + 1);
      }
    }),
  );

  const entry = createMemo(
    () => {
      version();
      observedHash = resolved().queryHash;

      const found = client.getQueryCache().get<TQueryFnData>(observedHash);

      return {
        hash: observedHash,
        removed: !found,
        data: found?.state.data,
        fetching: found?.state.fetchStatus === 'fetching',
      };
    },
    // The entry is a new object every time; its readers compare what they take from it.
    { equals: false },
  );

  const answer = createMemo<{ hash: string; data: TData | undefined }>(
    (previous) => {
      const { hash, removed, data } = entry();
      const kept = previous?.hash === hash ? previous.data : undefined;

      if (data === undefined) {
        return { hash, data: removed ? kept : undefined };
      }

      const select = resolved().select;
      const selected = select ? select(data) : (data as unknown as TData);

      return {
        hash,
        data: replaceEqualDeep(kept, selected) as TData,
      };
    },
  );

  const data = createMemo(() => answer().data);
  const isFetching = createMemo(() => entry().fetching);
  const isLoading = createMemo(() => isFetching() && data() === undefined);

  return { query, data, isFetching, isLoading };
};
