import {
  QueriesObserver,
  QueryObserver,
  useQueryClient,
  type DefaultError,
  type Query,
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

/** The fields of a result whose objects query-core hands out again. */
const SHARED_FIELDS = ['data', 'error', 'failureReason'] as const;

/** Plain objects and arrays: the values the store wraps and writes into. */
const isPlain = (value: unknown): value is object => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const prototype: unknown = Object.getPrototypeOf(value);

  return (
    Array.isArray(value) || prototype === Object.prototype || prototype === null
  );
};

/**
 * A copy of a plain value. One that cannot be copied (a function or a symbol inside) is given as
 * it is: a throw here would break every read of the result.
 */
const copyOf = (value: unknown): unknown => {
  if (!isPlain(value)) {
    return value;
  }

  try {
    return structuredClone(value);
  } catch {
    return value;
  }
};

type Detach = <TData, TError>(
  result: QueryObserverResult<TData, TError>,
) => QueryResult<TData, TError>;

/**
 * Gives the results of one query to the store with its own copies of the data and the errors.
 * The store reconciles by writing into the objects it holds, and query-core hands out the same
 * objects again (its cache, other keys, kept previous data), so given those the store would
 * change them and then show another key's values for this one. Items keep their identity through
 * the reconcile key, not through the objects of query-core.
 *
 * A copy is made only when query-core hands out another object, so a change of the fetch state
 * alone does not copy the data again.
 */
const createDetach = (): Detach => {
  const copies = new Map<string, { source: unknown; copy: unknown }>();

  return <TData, TError>(
    result: QueryObserverResult<TData, TError>,
  ): QueryResult<TData, TError> => {
    const detached: Record<string, unknown> = { ...result };

    for (const field of SHARED_FIELDS) {
      const source = result[field];
      let entry = copies.get(field);

      if (entry === undefined || entry.source !== source) {
        entry = { source, copy: copyOf(source) };
        copies.set(field, entry);
      }

      detached[field] = entry.copy;
    }

    return detached as unknown as QueryResult<TData, TError>;
  };
};

/**
 * A removed query stays with its observer, and reading the result would build an empty entry
 * that nothing fetches. With the next news of the observer, its options are handed over again,
 * which builds the entry anew and fetches it, as the next render of React does. Until then the
 * last result stays.
 *
 * A query removed while it fetches gives no news: the removal cancels the fetch silently and its
 * answer is lost. It is handed over again at once, after the removal is done.
 */
const createRemovalFollower = (
  client: QueryClient,
  isObserved: (query: Query) => boolean,
  reattach: () => void,
) => {
  let removed = false;
  let disposed = false;

  const consume = () => {
    if (removed && !disposed) {
      removed = false;
      reattach();
    }
  };

  onCleanup(() => {
    disposed = true;
  });
  onCleanup(
    client.getQueryCache().subscribe((event) => {
      if (event.type === 'removed' && isObserved(event.query)) {
        removed = true;

        if (event.query.state.fetchStatus === 'fetching') {
          queueMicrotask(consume);
        }
      }
    }),
  );

  return consume;
};

/**
 * Follows an observer of query-core: a version signal bumped by its listener, and a projection
 * of its result that the version recomputes. The listener is called synchronously, also from
 * inside a computation (setting options, building a cache entry), hence the owned write.
 */
const createObserverStore = <T extends object>(
  subscribe: (listener: () => void) => () => void,
  // Made by `createDetach`.
  read: () => T,
  key: ReconcileKey,
  // Called with each news of the observer, before the result is read.
  beforeRead: () => void,
): T => {
  const [version, setVersion] = createSignal(0, { ownedWrite: true });
  onCleanup(
    subscribe(() => {
      beforeRead();
      setVersion((value) => value + 1);
    }),
  );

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

  const detach = createDetach();

  return createObserverStore(
    (listener) => observer.subscribe(listener),
    () => detach(observer.getOptimisticResult(defaulted())),
    untrack(() => options().reconcile) ?? 'id',
    createRemovalFollower(
      client,
      (query) => observer.getCurrentQuery() === (query as unknown),
      () => observer.setOptions(untrack(defaulted)),
    ),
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

  // One per place in the list, as the items are matched.
  const detaches: Detach[] = [];

  return createObserverStore(
    (listener) => observer.subscribe(listener),
    () => {
      const results = observer.getOptimisticResult(defaulted(), undefined)[0];
      detaches.length = results.length;

      return results.map((result, index) => {
        const detach = detaches[index] ?? createDetach();
        detaches[index] = detach;

        return detach(result as unknown as QueryResult<TData, TError>);
      });
    },
    'id',
    createRemovalFollower(
      client,
      (query) => observer.getQueries().includes(query),
      () => observer.setQueries(untrack(defaulted)),
    ),
  );
};
