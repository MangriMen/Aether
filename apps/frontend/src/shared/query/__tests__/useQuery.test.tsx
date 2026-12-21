import type { JSX } from '@solidjs/web';

import { render } from '@solidjs/web';
import {
  keepPreviousData,
  QueryClient,
  QueryClientProvider,
  useMutation,
  useQueryClient,
} from '@tanstack/solid-query';
import { createEffect, createSignal, flush, Loading } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useQueries, useQuery, type QueryResult } from '../useQuery';

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (error: Error) => void;
};

const deferred = <T,>(): Deferred<T> => {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
};

/** One answer per key, settled by the test. */
const answers = () => {
  const map = new Map<number, Deferred<number>>();

  return (key: number) => {
    if (!map.has(key)) {
      map.set(key, deferred<number>());
    }

    return map.get(key)!;
  };
};

const disposers: (() => void)[] = [];
let diagnostics: string[] = [];

beforeEach(() => {
  diagnostics = [];

  for (const level of ['warn', 'error'] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      diagnostics.push(args.map(String).join(' '));
    });
  }
});

afterEach(() => {
  disposers.splice(0).forEach((dispose) => dispose());
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

const newClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false } } });

/**
 * Mounts `Body` as a component, as the app runs it, inside a query client and a loading boundary
 * with a visible fallback.
 */
const mount = (Body: () => JSX.Element, client = newClient()) => {
  const container = document.createElement('div');
  document.body.append(container);

  disposers.push(
    render(
      () => (
        <QueryClientProvider client={client}>
          <Loading fallback={<p>fallback</p>}>
            <Body />
          </Loading>
        </QueryClientProvider>
      ),
      container,
    ),
  );
  flush();

  return container;
};

/** What a query says of itself, as text the tests can match. */
const Status = (props: { query: QueryResult<unknown> }) => (
  <p>
    data:{String(props.query.data)} loading:{String(props.query.isLoading)}{' '}
    fetching:{String(props.query.isFetching)} error:
    {String(props.query.isError)} placeholder:
    {String(props.query.isPlaceholderData)}
  </p>
);

/** Waits for the text, flushing the pending updates on each try. */
const waitForText = (container: HTMLElement, text: string) =>
  vi.waitFor(() => {
    flush();
    expect(container.textContent).toContain(text);
  });

/** A query keyed by a signal, the key drawn next to the query to see whether its write is held. */
const mountKeyed = (
  options: { placeholderData?: typeof keepPreviousData } = {},
  client = newClient(),
) => {
  const [key, setKey] = createSignal(1);
  const answer = answers();

  const container = mount(() => {
    const query = useQuery(() => ({
      queryKey: ['keyed', key()] as const,
      queryFn: ({ queryKey }) => answer(queryKey[1]).promise,
      ...options,
    }));

    return (
      <>
        <span>key:{key()} </span>
        <Status query={query} />
      </>
    );
  }, client);

  return { container, setKey, answer };
};

describe('useQuery of shared/query', () => {
  it('should_show_no_data_and_not_fetch_for_a_disabled_query', () => {
    const queryFn = vi.fn(() => Promise.resolve(1));
    const container = mount(() => {
      const query = useQuery(() => ({
        queryKey: ['d'],
        queryFn,
        enabled: false,
      }));

      return <Status query={query} />;
    });

    expect(container.textContent).toBe(
      'data:undefined loading:false fetching:false error:false placeholder:false',
    );
    expect(queryFn).not.toHaveBeenCalled();
  });

  it('should_say_loading_without_the_fallback_during_the_first_load', async () => {
    const { container, answer } = mountKeyed();

    expect(container.textContent).toContain(
      'key:1 data:undefined loading:true fetching:true',
    );

    answer(1).resolve(1);
    await waitForText(container, 'data:1 loading:false fetching:false');
    expect(diagnostics).toEqual([]);
  });

  it('should_show_a_new_key_loading_at_once_without_holding_the_key', async () => {
    const { container, setKey, answer } = mountKeyed();
    answer(1).resolve(1);
    await waitForText(container, 'data:1');

    setKey(2);
    flush();

    expect(container.textContent).toContain(
      'key:2 data:undefined loading:true fetching:true',
    );

    answer(2).resolve(2);
    await waitForText(container, 'key:2 data:2 loading:false');
    expect(diagnostics).toEqual([]);
  });

  it('should_keep_the_previous_data_on_a_new_key_with_keep_previous_data', async () => {
    const { container, setKey, answer } = mountKeyed({
      placeholderData: keepPreviousData,
    });
    answer(1).resolve(1);
    await waitForText(container, 'data:1');

    setKey(2);
    flush();

    expect(container.textContent).toContain(
      'key:2 data:1 loading:false fetching:true error:false placeholder:true',
    );

    answer(2).resolve(2);
    await waitForText(container, 'data:2 loading:false fetching:false');
    expect(container.textContent).toContain('placeholder:false');
  });

  it('should_show_its_own_data_at_once_on_a_cached_key_with_a_fetch_in_flight', async () => {
    const client = newClient();
    const { container, setKey, answer } = mountKeyed({}, client);
    answer(1).resolve(1);
    await waitForText(container, 'data:1');
    setKey(2);
    answer(2).resolve(2);
    await waitForText(container, 'key:2 data:2');

    const inFlight = deferred<number>();
    void client.fetchQuery({
      queryKey: ['keyed', 1],
      queryFn: () => inFlight.promise,
    });
    setKey(1);
    flush();

    expect(container.textContent).toContain('key:1 data:1');

    inFlight.resolve(11);
    await waitForText(container, 'key:1 data:11');
  });

  it('should_keep_the_data_during_a_refetch_and_after_a_failed_one', async () => {
    let answer = deferred<number>();
    answer.resolve(1);
    let query!: QueryResult<number>;
    const container = mount(() => {
      query = useQuery(() => ({
        queryKey: ['r'],
        queryFn: () => answer.promise,
      }));

      return <Status query={query} />;
    });
    await waitForText(container, 'data:1');

    answer = deferred<number>();
    void query.refetch();
    flush();

    expect(container.textContent).toContain(
      'data:1 loading:false fetching:true',
    );

    answer.resolve(2);
    await waitForText(container, 'data:2 loading:false fetching:false');

    answer = deferred<number>();
    answer.reject(new Error('refetch failed'));
    void query.refetch();

    await waitForText(container, 'error:true');
    expect(container.textContent).toContain('data:2');
  });

  it('should_throw_nothing_when_the_first_load_fails', async () => {
    const container = mount(() => {
      const query = useQuery(() => ({
        queryKey: ['e'],
        queryFn: () => Promise.reject(new Error('first load failed')),
      }));

      return <Status query={query} />;
    });

    await waitForText(container, 'error:true');
    expect(container.textContent).toContain(
      'data:undefined loading:false fetching:false',
    );
    expect(container.textContent).not.toContain('fallback');
  });

  it('should_say_fetching_when_retrying_after_a_failed_first_load', async () => {
    let answer = deferred<number>();
    answer.reject(new Error('first load failed'));
    let query!: QueryResult<number>;
    const container = mount(() => {
      query = useQuery(() => ({
        queryKey: ['retry'],
        queryFn: () => answer.promise,
      }));

      return <Status query={query} />;
    });
    await waitForText(container, 'error:true');

    answer = deferred<number>();
    void query.refetch();
    flush();

    expect(container.textContent).toContain('data:undefined');
    expect(container.textContent).toContain('fetching:true');

    answer.resolve(3);
    await waitForText(container, 'data:3 loading:false fetching:false');
  });

  it('should_let_the_options_of_a_query_read_another_one_during_its_first_load', async () => {
    const first = deferred<number>();
    const secondFn = vi.fn((base: number) => Promise.resolve(base * 10));

    const container = mount(() => {
      const a = useQuery(() => ({
        queryKey: ['a'],
        queryFn: () => first.promise,
      }));
      const b = useQuery(() => ({
        queryKey: ['b', a.data],
        queryFn: () => secondFn(a.data!),
        enabled: !a.isLoading && a.data !== undefined,
      }));

      return <Status query={b} />;
    });

    expect(container.textContent).toContain('data:undefined loading:false');
    expect(secondFn).not.toHaveBeenCalled();

    first.resolve(4);
    await waitForText(container, 'data:40');
  });

  it('should_keep_the_identity_of_an_unchanged_item_and_not_rerun_its_reader', async () => {
    type Item = { id: number; name: string };
    let answer: Item[] = [
      { id: 1, name: 'a' },
      { id: 2, name: 'b' },
    ];
    let query!: QueryResult<Item[]>;
    const reads = vi.fn();
    const container = mount(() => {
      query = useQuery(() => ({
        queryKey: ['items'],
        queryFn: () => Promise.resolve(answer),
      }));
      createEffect(
        () => query.data?.[0]?.name,
        (name) => reads(name),
      );

      return <p>names:{query.data?.map((item) => item.name).join(',')}</p>;
    });
    await waitForText(container, 'names:a,b');
    const first = query.data?.[0];
    reads.mockClear();

    answer = [
      { id: 1, name: 'a' },
      { id: 2, name: 'B' },
    ];
    await query.refetch();
    await waitForText(container, 'names:a,B');

    expect(query.data?.[0]).toBe(first);
    expect(reads).not.toHaveBeenCalled();
  });

  it('should_show_the_new_data_by_the_end_of_a_mutation_that_invalidates_the_query', async () => {
    let server = 1;
    let mutate!: () => Promise<unknown>;
    const container = mount(() => {
      const client = useQueryClient();
      const query = useQuery(() => ({
        queryKey: ['m'],
        queryFn: () => Promise.resolve(server),
      }));
      const mutation = useMutation(() => ({
        mutationFn: () => {
          server = 2;

          return Promise.resolve();
        },
        onSuccess: () => client.invalidateQueries({ queryKey: ['m'] }),
      }));
      mutate = () => mutation.mutate();

      return <Status query={query} />;
    });
    await waitForText(container, 'data:1');

    await mutate();

    await waitForText(container, 'data:2 loading:false fetching:false');
    expect(diagnostics).toEqual([]);
  });

  it('should_fetch_a_removed_query_again_while_it_is_shown', async () => {
    const client = newClient();
    let calls = 0;
    const container = mount(() => {
      const query = useQuery(() => ({
        queryKey: ['removed'],
        queryFn: () => Promise.resolve(++calls),
        staleTime: 50,
      }));

      return <Status query={query} />;
    }, client);
    await waitForText(container, 'data:1');

    client.removeQueries({ queryKey: ['removed'] });

    await waitForText(container, 'data:2 loading:false fetching:false');
    expect(client.getQueryData(['removed'])).toBe(2);
  });

  it('should_keep_a_removed_query_shown_until_its_observer_has_news', async () => {
    const client = newClient();
    let calls = 0;
    const container = mount(() => {
      const query = useQuery(() => ({
        queryKey: ['removed-quiet'],
        queryFn: () => Promise.resolve(++calls),
        staleTime: Infinity,
      }));

      return <Status query={query} />;
    }, client);
    await waitForText(container, 'data:1');

    client.removeQueries({ queryKey: ['removed-quiet'] });
    await Promise.resolve();
    flush();

    expect(container.textContent).toContain(
      'data:1 loading:false fetching:false',
    );
    expect(calls).toBe(1);
  });

  it('should_fetch_again_a_query_removed_while_it_fetches', async () => {
    const client = newClient();
    const pending: Deferred<number>[] = [];
    const container = mount(() => {
      const query = useQuery(() => ({
        queryKey: ['removed-in-flight'],
        queryFn: () => {
          pending.push(deferred<number>());

          return pending.at(-1)!.promise;
        },
      }));

      return <Status query={query} />;
    }, client);
    await waitForText(container, 'fetching:true');

    client.removeQueries({ queryKey: ['removed-in-flight'] });
    await vi.waitFor(() => expect(pending).toHaveLength(2));
    pending.forEach((answer, index) => answer.resolve(index + 1));

    await waitForText(container, 'data:2 loading:false fetching:false');
  });

  it('should_show_data_that_cannot_be_copied', async () => {
    const container = mount(() => {
      const query = useQuery(() => ({
        queryKey: ['uncopyable'],
        queryFn: () => Promise.resolve({ name: 'one', open: () => 'opened' }),
      }));

      return (
        <p>
          shown:{query.data?.name} {query.data?.open()}
        </p>
      );
    });

    await waitForText(container, 'shown:one opened');
    expect(diagnostics).toEqual([]);
  });

  it('should_not_copy_the_data_again_when_only_the_fetch_state_changes', async () => {
    const client = newClient();
    const container = mount(() => {
      const query = useQuery(() => ({
        queryKey: ['same'],
        queryFn: () => Promise.resolve([{ id: 1, name: 'one' }]),
      }));

      return <p>shown:{query.data?.[0]?.name}</p>;
    }, client);
    await waitForText(container, 'shown:one');
    const clone = vi.spyOn(globalThis, 'structuredClone');

    await client.refetchQueries({ queryKey: ['same'] });
    flush();

    expect(clone).not.toHaveBeenCalled();
  });

  it('should_show_the_error_of_the_key_when_the_key_comes_back', async () => {
    // Launcher errors come from the backend as plain objects.
    const errorOf = (key: number) => ({
      payload: { detail: `missing-${key}` },
    });
    const client = newClient();
    client.setQueryData(['failed', 2], 2);
    await client
      .fetchQuery({
        queryKey: ['failed', 2],
        queryFn: () => Promise.reject(errorOf(2)),
      })
      .catch(() => undefined);
    const answerWith = {
      data: (key: number) => Promise.resolve(key),
      error: (key: number) => Promise.reject(errorOf(key)),
      never: () => new Promise<number>(() => undefined),
    };
    let answer: keyof typeof answerWith = 'data';
    const [key, setKey] = createSignal(1);
    let query!: QueryResult<number>;

    const container = mount(() => {
      query = useQuery(() => ({
        queryKey: ['failed', key()] as const,
        queryFn: ({ queryKey }) => answerWith[answer](queryKey[1]),
      }));
      const error = () =>
        (query.error as ReturnType<typeof errorOf> | null)?.payload.detail;

      return (
        <p>
          data:{query.data} error:{error()}
        </p>
      );
    }, client);
    await waitForText(container, 'data:1');
    answer = 'error';
    await query.refetch();
    await waitForText(container, 'error:missing-1');
    answer = 'never';

    setKey(2);
    await waitForText(container, 'error:missing-2');
    setKey(1);

    await waitForText(container, 'error:missing-1');
    expect(client.getQueryState(['failed', 2])?.error).toEqual(errorOf(2));
  });

  describe.each([
    ['items with ids', (name: string) => [{ id: 1, name }]],
    ['items without ids', (name: string) => [{ name }]],
    ['a nested object', (name: string) => ({ meta: { name } })],
  ])('when the key comes back to %s cached', (_, answer) => {
    it.each([false, true])(
      'should_show_the_data_of_the_key_and_keep_the_cache_with_keep_previous_data_%s',
      async (keepPrevious) => {
        const client = newClient();
        client.setQueryData(['back', 2], answer('two'));
        const [key, setKey] = createSignal(1);

        const container = mount(() => {
          const query = useQuery(() => ({
            queryKey: ['back', key()] as const,
            queryFn: ({ queryKey }) =>
              Promise.resolve(answer(`k${queryKey[1]}`)),
            staleTime: Infinity,
            placeholderData: keepPrevious ? keepPreviousData : undefined,
          }));

          return <p>shown:{JSON.stringify(query.data)}</p>;
        }, client);
        await waitForText(container, JSON.stringify(answer('k1')));

        setKey(2);
        await waitForText(container, JSON.stringify(answer('two')));
        setKey(1);
        await waitForText(container, JSON.stringify(answer('k1')));
        setKey(2);
        await waitForText(container, JSON.stringify(answer('two')));

        expect(client.getQueryData(['back', 1])).toEqual(answer('k1'));
        expect(client.getQueryData(['back', 2])).toEqual(answer('two'));
      },
    );
  });
});

describe('useQueries of shared/query', () => {
  it('should_show_each_query_by_its_place_when_a_cached_one_is_put_first', async () => {
    const client = newClient();
    client.setQueryData(['front', 'c'], { k3: 'c3' });
    const answers: Record<string, Record<string, string>> = {
      a: { k1: 'a1' },
      b: { k2: 'b2' },
    };
    const [ids, setIds] = createSignal(['a', 'b']);

    const container = mount(() => {
      const queries = useQueries(() =>
        ids().map((id) => ({
          queryKey: ['front', id],
          queryFn: () => Promise.resolve({ ...answers[id] }),
          staleTime: Infinity,
        })),
      );

      return (
        <p>
          {queries
            .map((query) => Object.values(query.data ?? {}).join(','))
            .join('|')}
        </p>
      );
    }, client);
    await waitForText(container, 'a1|b2');

    setIds(['c', 'a', 'b']);
    await waitForText(container, 'c3|a1|b2');

    expect(client.getQueryData(['front', 'a'])).toEqual({ k1: 'a1' });
  });

  it('should_follow_each_query_and_keep_the_identity_of_an_item_on_a_new_list', async () => {
    const [ids, setIds] = createSignal(['disabled']);
    let queries!: readonly QueryResult<number>[];

    const container = mount(() => {
      queries = useQueries(() =>
        ids().map((id) => ({
          queryKey: ['many', id],
          queryFn: () => Promise.resolve(id.length),
          enabled: id !== 'disabled',
        })),
      );

      return <p>count:{queries.length}</p>;
    });

    expect(container.textContent).toBe('count:1');
    expect(queries[0]?.data).toBeUndefined();
    expect(queries[0]?.isLoading).toBe(false);
    const first = queries[0];

    setIds(['disabled', 'ab']);
    await waitForText(container, 'count:2');
    await vi.waitFor(() => {
      flush();
      expect(queries[1]?.data).toBe(2);
    });

    expect(queries[0]).toBe(first);
    expect(diagnostics).toEqual([]);
  });

  it('should_fetch_a_removed_query_again_while_it_is_shown', async () => {
    const client = newClient();
    let calls = 0;
    let queries!: readonly QueryResult<number>[];

    const container = mount(() => {
      queries = useQueries(() => [
        {
          queryKey: ['many-removed'],
          queryFn: () => Promise.resolve(++calls),
          staleTime: 50,
        },
      ]);

      return <Status query={queries[0]!} />;
    }, client);
    await waitForText(container, 'data:1');

    client.removeQueries({ queryKey: ['many-removed'] });

    await waitForText(container, 'data:2 loading:false fetching:false');
    expect(client.getQueryData(['many-removed'])).toBe(2);
  });

  it('should_fetch_again_a_query_removed_while_it_fetches', async () => {
    const client = newClient();
    const pending: Deferred<number>[] = [];
    let queries!: readonly QueryResult<number>[];

    const container = mount(() => {
      queries = useQueries(() => [
        {
          queryKey: ['many-removed-in-flight'],
          queryFn: () => {
            pending.push(deferred<number>());

            return pending.at(-1)!.promise;
          },
        },
      ]);

      return <Status query={queries[0]!} />;
    }, client);
    await waitForText(container, 'fetching:true');

    client.removeQueries({ queryKey: ['many-removed-in-flight'] });
    await vi.waitFor(() => expect(pending).toHaveLength(2));
    pending.forEach((answer, index) => answer.resolve(index + 1));

    await waitForText(container, 'data:2 loading:false fetching:false');
  });
});
