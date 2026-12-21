import {
  QueriesObserver,
  QueryObserver,
  useQueryClient,
  type DefaultError,
  type QueryClient,
  type QueryKey,
  type QueryObserverOptions,
  type QueryObserverResult,
} from '@tanstack/solid-query';
import {
  createMemo,
  createProjection,
  createRenderEffect,
  createSignal,
  onCleanup,
  untrack,
  type Accessor,
  type ProjectionOptions,
} from 'solid-js';

/**
 * The result of {@link useQuery}: the observer result of query-core, as solid-query 5 gave it.
 * `data` is `undefined` until the query has data, and no read waits or throws.
 */
export type QueryResult<
  TData = unknown,
  TError = DefaultError,
> = QueryObserverResult<TData, TError>;

/** How items of the result are matched on each update: a property name, a function or `null`. */
type ReconcileKey = ProjectionOptions['key'];

export type QueryOptions<
  TQueryFnData = unknown,
  TError = DefaultError,
  TData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
> = QueryObserverOptions<
  TQueryFnData,
  TError,
  TData,
  TQueryFnData,
  TQueryKey
> & {
  /**
   * The key the data is reconciled by, so an unchanged item keeps its identity and its readers do
   * not run again. Defaults to `'id'`. Read once.
   */
  reconcile?: ReconcileKey;
};

const withOptimisticDefaults = <
  TQueryFnData,
  TError,
  TData,
  TQueryKey extends QueryKey,
>(
  client: QueryClient,
  options: QueryOptions<TQueryFnData, TError, TData, TQueryKey>,
) => {
  const defaulted = client.defaultQueryOptions(options);
  // What the result will be once the observer has the options, so a new key says at once that it
  // loads, before the render effect below hands it over.
  defaulted._optimisticResults = 'optimistic';

  return defaulted;
};

/**
 * The result for the store, with its own copy of the data. The store reconciles by writing into
 * the objects it holds, and query-core hands out the same data objects again (its cache, other
 * keys, kept previous data), so given those the store would change them and then show another
 * key's values for this one. Items keep their identity through the reconcile key, not through
 * the objects of query-core.
 */
const detach = <TData, TError>(
  result: QueryObserverResult<TData, TError>,
): QueryResult<TData, TError> =>
  ({ ...result, data: structuredClone(result.data) }) as QueryResult<
    TData,
    TError
  >;

/**
 * Follows an observer of query-core: a version signal bumped by its listener, and a projection
 * of its result that the version recomputes. The listener is called synchronously, also from
 * inside a computation (setting options, building a cache entry), hence the owned write.
 */
const createObserverStore = <T extends object>(
  subscribe: (listener: () => void) => () => void,
  // A fresh object on each call, made by `detach`.
  read: () => T,
  key: ReconcileKey,
): T => {
  const [version, setVersion] = createSignal(0, { ownedWrite: true });
  onCleanup(subscribe(() => setVersion((value) => value + 1)));

  return createProjection<T>(
    () => {
      version();

      return read();
    },
    // The seed is a plain object; the type of `createProjection` rules out only functions.
    untrack(read) as never,
    { key },
  );
};

/**
 * `useQuery` with the model of solid-query 5: an observer of query-core writes its results into
 * a store, so no read waits, throws, or holds the update that changed the key (the data read of
 * solid-query 6 does all three). `placeholderData: keepPreviousData` works as in version 5.
 *
 * Call it in the body of a component or a hook, not inside JSX: there it would be created again
 * on every read.
 */
export const useQuery = <
  TQueryFnData = unknown,
  TError = DefaultError,
  TData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
>(
  options: Accessor<QueryOptions<TQueryFnData, TError, TData, TQueryKey>>,
): QueryResult<TData, TError> => {
  const client = useQueryClient();
  const defaulted = createMemo(() => withOptimisticDefaults(client, options()));
  const observer = new QueryObserver(client, untrack(defaulted));

  createRenderEffect(defaulted, (next) => observer.setOptions(next));

  // A removed query stays with its observer, and reading the result would build an empty entry
  // that nothing fetches. Handing the options over again, as each render of React does, builds
  // the entry anew and fetches it.
  onCleanup(
    client.getQueryCache().subscribe((event) => {
      if (
        event.type === 'removed' &&
        event.query === observer.getCurrentQuery()
      ) {
        observer.setOptions(untrack(defaulted));
      }
    }),
  );

  return createObserverStore(
    (listener) => observer.subscribe(listener),
    () => detach(observer.getOptimisticResult(defaulted())),
    untrack(() => options().reconcile) ?? 'id',
  );
};

/**
 * `useQueries` for queries of one kind, with the model of {@link useQuery}. The list is a store
 * in the order of the options, matched by place: read an item by the index of its options. The
 * data inside is reconciled by `'id'`; the `reconcile` option of a query is not read here.
 */
export const useQueries = <
  TQueryFnData = unknown,
  TError = DefaultError,
  TData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
>(
  queries: Accessor<QueryOptions<TQueryFnData, TError, TData, TQueryKey>[]>,
): readonly QueryResult<TData, TError>[] => {
  const client = useQueryClient();
  const defaulted = createMemo(() =>
    queries().map(
      (query) =>
        withOptimisticDefaults(
          client,
          query,
        ) as unknown as QueryObserverOptions,
    ),
  );
  const observer = new QueriesObserver(client, untrack(defaulted));

  createRenderEffect(defaulted, (next) => observer.setQueries(next));

  return createObserverStore(
    (listener) => observer.subscribe(listener),
    () =>
      observer
        .getOptimisticResult(defaulted(), undefined)[0]
        .map((result) =>
          detach(result as unknown as QueryResult<TData, TError>),
        ),
    'id',
  );
};
