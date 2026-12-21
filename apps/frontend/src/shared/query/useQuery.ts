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
type ReconcileKey = string | ((item: NonNullable<unknown>) => unknown) | null;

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

const optimistic = <TQueryFnData, TError, TData, TQueryKey extends QueryKey>(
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
 * Follows an observer of query-core: a version signal bumped by its listener, and a projection
 * of its result that the version recomputes. The listener is called synchronously, also from
 * inside a computation (setting options, building a cache entry), hence the owned write.
 */
const createObserverStore = <T extends object>(
  subscribe: (listener: () => void) => () => void,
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
    { key: key as never },
  );
};

/**
 * `useQuery` with the model of solid-query 5: an observer of query-core writes its results into
 * a store. Nothing here is async, so a read never waits on a loading boundary, never throws, and
 * a new key never holds the update that set it, unlike `useQuery` of solid-query 6, whose data
 * read holds every write of the update until the new key has data. `placeholderData:
 * keepPreviousData` keeps the data of the previous key.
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
  const defaulted = createMemo(() => optimistic(client, options()));
  const observer = new QueryObserver(client, untrack(defaulted));

  createRenderEffect(defaulted, (next) => observer.setOptions(next));

  return createObserverStore(
    (listener) => observer.subscribe(listener),
    () => ({ ...observer.getOptimisticResult(defaulted()) }),
    untrack(() => options().reconcile) ?? 'id',
  );
};

/**
 * `useQueries` for queries of one kind, with the model of {@link useQuery}. The list is a store
 * in the order of the options; an item keeps its identity while its query stays.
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
      (query) => optimistic(client, query) as unknown as QueryObserverOptions,
    ),
  );
  const observer = new QueriesObserver(client, untrack(defaulted));

  createRenderEffect(defaulted, (next) => observer.setQueries(next));

  return createObserverStore(
    (listener) => observer.subscribe(listener),
    () =>
      observer
        .getOptimisticResult(defaulted(), undefined)[0]
        .map(
          (result) => ({ ...result }) as unknown as QueryResult<TData, TError>,
        ),
    'id',
  );
};
