import {
  replaceEqualDeep,
  useQuery,
  useQueryClient,
  type DefaultError,
  type QueryKey,
  type UndefinedInitialDataOptions,
} from '@tanstack/solid-query';
import {
  createMemo,
  createProjection,
  createSignal,
  latest,
  onCleanup,
  type Accessor,
  type ProjectionOptions,
} from 'solid-js';

export type AnsweredQueryConfig = {
  /**
   * For lists and forms: `data` is a store matched by this key, so an item that changed keeps its
   * identity and only the readers of what changed run again. The data must be cloneable. Read once.
   */
  reconcile?: ProjectionOptions['key'];
};

/** A store writes into the objects it holds, and these are the cache's: it gets a copy. */
const createReconciled = <T>(
  source: Accessor<T>,
  key: ProjectionOptions['key'],
): Accessor<T> => {
  const store = createProjection<{ value: T | undefined }>(
    () => ({ value: structuredClone(source()) }),
    { value: undefined },
    { key },
  );

  return () => store.value as T;
};

/**
 * A query for a status always on screen, with no `<Loading>` or `<Errored>` of its own.
 *
 * `data`, `error`, `isFetching` and `isLoading` are read from the query cache, so reading them
 * never suspends, throws or holds another part of the screen until a fetch is over. `query` is
 * the solid-query 6 query, for `refetch` and the flags of a settled answer (`isError`,
 * `isSuccess`); what waits or lags there is left out of the type (its `data` and fetching flags
 * wait forever for a disabled query with nothing cached). `select` must not throw.
 *
 * - `data` is `undefined` until the current key has an answer (a failed first load stays
 *   silent), then the answer, kept through a refetch and its failure. It is the cached object
 *   itself (after `select`), with the identity of the parts that did not change: do not mutate.
 *   With `reconcile` it is a store of a copy instead.
 * - `isFailed` is for an error screen with `refetch` as its retry: an error and no answer. A
 *   retry of it is loading again, not failed.
 * - A disabled query waits for nothing; one that only reads the cache (`enabled: false`) sees
 *   `setQueryData` and `fetchQuery`.
 * - `removeQueries` does not take the answer away while the key stays and nothing fetches it
 *   again.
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
  { reconcile }: AnsweredQueryConfig = {},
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
    // Solid holds a plain read of a signal written while another query of the same tick is
    // still fetching; `latest` sees it at once.
    latest(version);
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

  const plain = createMemo(() => answer().data);
  const data =
    reconcile === undefined ? plain : createReconciled(plain, reconcile);
  const isFetching = createMemo(
    () => found()?.state.fetchStatus === 'fetching',
  );
  const isLoading = createMemo(
    () => isFetching() && answer().data === undefined,
  );
  // With `isFetching`, so that a failed refetch does not look like a fresh answer.
  const error = createMemo(
    () => (found()?.state.error ?? null) as TError | null,
  );

  // Reading these from the solid-query query suspends or holds the screen, or lags behind.
  const flags = query as Omit<
    typeof query,
    | 'data'
    | 'error'
    | 'fetchStatus'
    | 'isFetching'
    | 'isLoading'
    | 'isRefetching'
  >;

  // The query failed and there is nothing to show: a failed refetch of an answer is not this.
  const isFailed = createMemo(
    () => error() !== null && answer().data === undefined,
  );
  const refetch = () => void query.refetch();

  return {
    query: flags,
    data,
    error,
    isFetching,
    isLoading,
    isFailed,
    refetch,
  };
};
