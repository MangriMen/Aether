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
 * `isSuccess`, `fetchStatus`); its `data` and its fetching flags are left out of the type, as
 * they wait, forever for a disabled query with nothing cached. `select` must not throw.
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
    Omit<
      ReturnType<
        UndefinedInitialDataOptions<TQueryFnData, TError, TData, TQueryKey>
      >,
      // `data` comes from the cache, where a placeholder never is.
      'placeholderData'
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

  const found = () => {
    version();
    observedHash = resolved().queryHash;

    return client.getQueryCache().get<TQueryFnData>(observedHash);
  };

  const cached = createMemo(
    () => {
      const entry = found();

      return {
        hash: resolved().queryHash,
        removed: !entry,
        data: entry?.state.data,
      };
    },
    // Most cache events change none of these.
    {
      equals: (a, b) =>
        a.hash === b.hash && a.removed === b.removed && a.data === b.data,
    },
  );

  const answer = createMemo<{ hash: string; data: TData | undefined }>(
    (previous) => {
      const { hash, removed, data } = cached();
      const kept = previous?.hash === hash ? previous.data : undefined;

      if (data === undefined) {
        return { hash, data: removed ? kept : undefined };
      }

      const select = resolved().select;

      // The cache already keeps the identity of what did not change; `select` does not.
      return {
        hash,
        data: select
          ? (replaceEqualDeep(kept, select(data)) as TData)
          : (data as unknown as TData),
      };
    },
  );

  const data = createMemo(() => answer().data);
  const isFetching = createMemo(
    () => found()?.state.fetchStatus === 'fetching',
  );
  const isLoading = createMemo(() => isFetching() && data() === undefined);

  // Reading these from the solid-query query suspends or holds the screen.
  const flags = query as Omit<
    typeof query,
    'data' | 'isFetching' | 'isLoading' | 'isRefetching'
  >;

  return { query: flags, data, isFetching, isLoading };
};
