import { skipToken } from '@tanstack/solid-query';
import {
  createEffect,
  createRoot,
  createSignal,
  flush,
  Loading,
  Show,
} from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

import { useAnsweredQuery } from '../useAnsweredQuery';
import { useQuery } from '../useQuery';

type Release = { tag: string; notes: string };
type Info = { current: string; releases: Release[] };

const command = vi.fn<(key: string) => Promise<Info>>();
const calls = deferredCalls(command);

const queryTest = setupQueryTest();

const info = (current: string, ...tags: string[]): Info => ({
  current,
  releases: tags.map((tag) => ({ tag, notes: `notes of ${tag}` })),
});

let answered: ReturnType<typeof useAnsweredQuery<Info>> | undefined;

/** Mounts the hook for `key`; with `enabled: false` it only reads the cache. */
const mountAnswered = (
  key: () => string,
  options: { enabled?: boolean } = {},
) => {
  const Probe = () => {
    answered = useAnsweredQuery(() => ({
      queryKey: ['info', key()] as const,
      queryFn: ({ queryKey }) => command(queryKey[1]),
      enabled: options.enabled ?? true,
    }));

    return <p>{answered.data()?.current ?? 'none'}</p>;
  };

  const { client, container } = queryTest.mount(() => <Probe />);

  return { client, container, answered: answered! };
};

describe('useAnsweredQuery', () => {
  it('should_give_undefined_without_suspending_when_nothing_has_answered', async () => {
    const { container, answered } = mountAnswered(() => 'a');

    expect(answered.data()).toBeUndefined();
    expect(container.textContent).toBe('none');

    await calls.answer(0, info('v1'));
    await waitUntil(() => expect(container.textContent).toBe('v1'));
    queryTest.expectNothingLeaked();
  });

  it('should_stay_silent_when_the_first_load_fails_and_answer_on_retry', async () => {
    const { container, answered } = mountAnswered(() => 'a');

    await calls.fail(0);
    await waitUntil(() => expect(answered.query.isError).toBe(true));
    expect(container.textContent).toBe('none');

    void answered.query.refetch();
    await waitUntil(() => expect(answered.isFetching()).toBe(true));
    await calls.answer(1, info('v1'));
    await waitUntil(() => expect(container.textContent).toBe('v1'));
    queryTest.expectNothingLeaked();
  });

  it('should_keep_the_answer_through_a_refetch_and_its_failure', async () => {
    const { client, container, answered } = mountAnswered(() => 'a');

    await calls.answer(0, info('v1'));
    await waitUntil(() => expect(container.textContent).toBe('v1'));

    void client.refetchQueries({ queryKey: ['info'] });
    await waitUntil(() => expect(answered.isFetching()).toBe(true));
    expect(container.textContent).toBe('v1');

    await calls.fail(1);
    await waitUntil(() => expect(answered.query.isRefetchError).toBe(true));
    expect(answered.data()?.current).toBe('v1');
    queryTest.expectNothingLeaked();
  });

  it('should_be_failed_after_a_failed_first_load_and_loading_again_on_refetch', async () => {
    const { answered } = mountAnswered(() => 'a');

    expect(answered.isFailed()).toBe(false);

    await calls.fail(0);
    await waitUntil(() => expect(answered.isFailed()).toBe(true));

    answered.refetch();
    await waitUntil(() => expect(answered.isLoading()).toBe(true));
    expect(answered.isFailed()).toBe(false);

    await calls.answer(1, info('v1'));
    await waitUntil(() => expect(answered.data()?.current).toBe('v1'));
    expect(answered.isFailed()).toBe(false);
    queryTest.expectNothingLeaked();
  });

  it('should_not_be_failed_when_a_refetch_of_an_answer_fails', async () => {
    const { answered } = mountAnswered(() => 'a');

    await calls.answer(0, info('v1'));
    await waitUntil(() => expect(answered.data()?.current).toBe('v1'));

    answered.refetch();
    await calls.fail(1);
    await waitUntil(() => expect(answered.error()).not.toBeNull());

    expect(answered.isFailed()).toBe(false);
    queryTest.expectNothingLeaked();
  });

  it('should_be_failed_for_the_key_that_has_no_answer_only', async () => {
    const [key, setKey] = createSignal('a', { ownedWrite: true });
    // eslint-disable-next-line solid/reactivity -- read by the query options
    const { answered } = mountAnswered(() => key());

    await calls.answer(0, info('v1'));
    await waitUntil(() => expect(answered.data()?.current).toBe('v1'));

    setKey('b');
    await calls.fail(1);
    await waitUntil(() => expect(answered.isFailed()).toBe(true));

    setKey('a');
    await waitUntil(() => expect(answered.isFailed()).toBe(false));
  });

  it('should_show_cache_writes_when_the_query_only_reads_the_cache', async () => {
    const { client, container } = mountAnswered(() => 'a', { enabled: false });

    expect(container.textContent).toBe('none');

    client.setQueryData(['info', 'a'], info('v2'));
    await waitUntil(() => expect(container.textContent).toBe('v2'));
    expect(calls.count).toBe(0);
    queryTest.expectNothingLeaked();
  });

  it('should_show_a_field_and_a_nested_array_changed_in_place_by_set_query_data', async () => {
    const { client, answered } = mountAnswered(() => 'a', { enabled: false });

    client.setQueryData(['info', 'a'], info('v1', 'v1'));
    await waitUntil(() => expect(answered.data()?.releases).toHaveLength(1));

    client.setQueryData(['info', 'a'], info('v1', 'v1', 'v2', 'v3'));
    await waitUntil(() =>
      expect(answered.data()?.releases.map((r) => r.tag)).toEqual([
        'v1',
        'v2',
        'v3',
      ]),
    );

    client.setQueryData<Info>(['info', 'a'], (old) => ({
      ...old!,
      releases: old!.releases.map((r) =>
        r.tag === 'v2' ? { ...r, notes: 'changed' } : r,
      ),
    }));
    await waitUntil(() =>
      expect(answered.data()?.releases[1]?.notes).toBe('changed'),
    );
    queryTest.expectNothingLeaked();
  });

  it('should_keep_the_identity_of_parts_that_did_not_change', async () => {
    const { client, answered } = mountAnswered(() => 'a', { enabled: false });

    client.setQueryData(['info', 'a'], info('v1', 'v1', 'v2'));
    await waitUntil(() => expect(answered.data()).toBeDefined());
    const before = answered.data()!;

    client.setQueryData<Info>(['info', 'a'], (old) => ({
      ...old!,
      current: 'v2',
    }));
    await waitUntil(() => expect(answered.data()?.current).toBe('v2'));

    expect(answered.data()).not.toBe(before);
    expect(answered.data()!.releases).toBe(before.releases);
  });

  it('should_read_items_in_an_effect_during_a_refetch_without_throwing', async () => {
    const { client, answered } = mountAnswered(() => 'a');
    const seen: string[] = [];

    await calls.answer(0, info('v1', 'v1', 'v2'));
    await waitUntil(() => expect(answered.data()).toBeDefined());

    const dispose = createRoot((dispose) => {
      createEffect(
        () => answered.data()?.releases,
        (releases) => {
          seen.push((releases ?? []).map((r) => r.notes).join(','));
        },
      );

      return dispose;
    });
    flush();

    void client.refetchQueries({ queryKey: ['info'] });
    await waitUntil(() => expect(answered.isFetching()).toBe(true));
    await calls.answer(1, info('v1', 'v1', 'v2', 'v3'));
    await waitUntil(() => expect(seen.at(-1)).toContain('notes of v3'));

    dispose();
    queryTest.expectNothingLeaked();
  });

  it('should_give_undefined_at_once_when_the_key_moves_to_one_not_cached', async () => {
    const [key, setKey] = createRoot(() => createSignal('a'));
    const { container, answered } = mountAnswered(key);

    await calls.answer(0, info('v1'));
    await waitUntil(() => expect(container.textContent).toBe('v1'));

    setKey('b');
    await vi.waitFor(() => expect(calls.count).toBe(2));
    await waitUntil(() => expect(container.textContent).toBe('none'));
    expect(answered.data()).toBeUndefined();

    await calls.answer(1, info('v9'));
    await waitUntil(() => expect(container.textContent).toBe('v9'));
    expect(answered.data()?.current).toBe('v9');
    queryTest.expectNothingLeaked();
  });

  it('should_show_the_data_of_a_cached_key_whose_fetch_is_in_flight', async () => {
    const [key, setKey] = createRoot(() => createSignal('a'));
    const { client, container, answered } = mountAnswered(key);

    await calls.answer(0, info('a1'));
    await waitUntil(() => expect(container.textContent).toBe('a1'));
    client.setQueryData(['info', 'b'], info('b1'));
    void client.prefetchQuery({
      queryKey: ['info', 'b'],
      queryFn: () => command('b'),
    });
    await vi.waitFor(() => expect(calls.count).toBe(2));

    setKey('b');
    await waitUntil(() => expect(container.textContent).toBe('b1'));
    expect(answered.isFetching()).toBe(true);
    expect(answered.isLoading()).toBe(false);

    await calls.answer(1, info('b2'));
    await waitUntil(() => expect(container.textContent).toBe('b2'));
    queryTest.expectNothingLeaked();
  });

  it('should_read_in_a_part_opened_during_a_refetch_without_waiting_for_it', async () => {
    const [open, setOpen] = createRoot(() => createSignal(false));

    const Probe = () => {
      answered = useAnsweredQuery(() => ({
        queryKey: ['info', 'a'] as const,
        queryFn: () => command('a'),
      }));

      return (
        <Show when={open()}>
          <p>{answered.data()?.current}</p>
        </Show>
      );
    };

    const { client, container } = queryTest.mount(() => <Probe />);

    await calls.answer(0, info('v1'));
    await waitUntil(() => expect(answered!.data()).toBeDefined());
    void client.refetchQueries({ queryKey: ['info'] });
    await waitUntil(() => expect(answered!.isFetching()).toBe(true));

    setOpen(true);
    await waitUntil(() => expect(container.textContent).toBe('v1'));
    expect(calls.count).toBe(2);

    await calls.answer(1, info('v2'));
    await waitUntil(() => expect(container.textContent).toBe('v2'));
    queryTest.expectNothingLeaked();
  });

  it('should_not_wait_for_a_suspending_query_refetched_at_the_same_time', async () => {
    const Slow = () => {
      const slow = useQuery(() => ({
        queryKey: ['info', 'slow'] as const,
        queryFn: () => command('slow'),
      }));

      return (
        <Loading>
          <i>{slow.data?.current}</i>
        </Loading>
      );
    };

    const Probe = () => {
      answered = useAnsweredQuery(() => ({
        queryKey: ['info', 'a'] as const,
        queryFn: () => command('a'),
      }));

      return <p>{answered.data()?.current ?? 'none'}</p>;
    };

    const { client, container } = queryTest.mount(() => (
      <>
        <Probe />
        <Slow />
      </>
    ));
    const shown = () => container.querySelector('p')!.textContent;

    await calls.answer(0, info('a1'));
    await calls.answer(1, info('s1'));
    await waitUntil(() => expect(container.textContent).toBe('a1s1'));

    void client.invalidateQueries({ queryKey: ['info'] });
    await waitUntil(() => expect(answered!.isFetching()).toBe(true));
    await calls.answer(2, info('a2'));
    await waitUntil(() => expect(shown()).toBe('a2'));

    client.setQueryData(['info', 'a'], info('a3'));
    await waitUntil(() => expect(shown()).toBe('a3'));

    await calls.answer(3, info('s2'));
    await waitUntil(() => expect(container.textContent).toBe('a3s2'));
    queryTest.expectNothingLeaked();
  });

  it('should_keep_the_identity_of_selected_parts_and_not_carry_them_to_another_key', async () => {
    const [key, setKey] = createRoot(() => createSignal('a'));
    let data: (() => { releases: Release[] } | undefined) | undefined;

    const Probe = () => {
      data = useAnsweredQuery(() => ({
        queryKey: ['info', key()] as const,
        queryFn: ({ queryKey }) => command(queryKey[1]),
        enabled: false,
        select: (value: Info) => ({ releases: value.releases }),
      })).data;

      return <p>{data()?.releases.length ?? 'none'}</p>;
    };

    const { client, container } = queryTest.mount(() => <Probe />);

    client.setQueryData(['info', 'a'], info('v1', 'v1'));
    await waitUntil(() => expect(container.textContent).toBe('1'));
    const before = data!();

    client.setQueryData(['info', 'a'], info('v2', 'v1'));
    await new Promise((resolve) => setTimeout(resolve));
    flush();
    expect(data!()).toBe(before);

    setKey('b');
    await waitUntil(() => expect(container.textContent).toBe('none'));
    queryTest.expectNothingLeaked();
  });

  it('should_not_report_loading_when_the_key_moves_to_a_disabled_one', async () => {
    const [key, setKey] = createRoot(() => createSignal('a'));

    const Probe = () => {
      answered = useAnsweredQuery(() => ({
        queryKey: ['info', key()] as const,
        queryFn: ({ queryKey }) => command(queryKey[1]),
        enabled: key() !== '',
      }));

      return <p>{answered.data()?.current ?? 'none'}</p>;
    };

    const { container } = queryTest.mount(() => <Probe />);

    await waitUntil(() => expect(answered!.isLoading()).toBe(true));
    setKey('');
    await waitUntil(() => expect(answered!.isLoading()).toBe(false));
    expect(answered!.isFetching()).toBe(false);
    expect(container.textContent).toBe('none');
    queryTest.expectNothingLeaked();
  });

  it('asks nothing under skipToken and has no data once the parameters are gone', async () => {
    const [param, setParam] = createRoot(() => createSignal<string>());

    const Probe = () => {
      answered = useAnsweredQuery(() => {
        const current = param();

        return {
          queryKey: ['info', current ?? 'idle'] as const,
          queryFn: current ? () => command(current) : skipToken,
        };
      });

      return <p>{answered.data()?.current ?? 'none'}</p>;
    };

    const { container } = queryTest.mount(() => <Probe />);

    expect(calls.count).toBe(0);
    expect(answered!.isLoading()).toBe(false);
    expect(answered!.isFailed()).toBe(false);

    setParam('a');
    await waitUntil(() => expect(answered!.isLoading()).toBe(true));
    await calls.answer(0, info('v1'));
    await waitUntil(() => expect(container.textContent).toBe('v1'));

    setParam(undefined);
    await waitUntil(() => expect(container.textContent).toBe('none'));
    expect(answered!.data()).toBeUndefined();
    expect(calls.count).toBe(1);
    queryTest.expectNothingLeaked();
  });

  it('should_keep_the_answer_after_remove_queries', async () => {
    const { client, container, answered } = mountAnswered(() => 'a');

    await calls.answer(0, info('v1'));
    await waitUntil(() => expect(container.textContent).toBe('v1'));

    client.removeQueries({ queryKey: ['info'] });
    await new Promise((resolve) => setTimeout(resolve));
    flush();

    expect(answered.data()?.current).toBe('v1');
    expect(container.textContent).toBe('v1');
    queryTest.expectNothingLeaked();
  });

  it('should_give_the_selected_data_and_see_every_write', async () => {
    const Probe = () => {
      const { data } = useAnsweredQuery(() => ({
        queryKey: ['info', 'a'] as const,
        queryFn: () => command('a'),
        enabled: false,
        select: (value: Info) => value.current,
      }));

      return <p>{data() ?? 'none'}</p>;
    };

    const { client, container } = queryTest.mount(() => <Probe />);
    // Two writes within one millisecond leave the same `dataUpdatedAt`.
    vi.spyOn(Date, 'now').mockReturnValue(1000);

    client.setQueryData(['info', 'a'], info('v1'));
    await waitUntil(() => expect(container.textContent).toBe('v1'));
    client.setQueryData(['info', 'a'], info('v2'));
    await waitUntil(() => expect(container.textContent).toBe('v2'));
    queryTest.expectNothingLeaked();
  });

  it('should_show_the_error_of_the_key_when_the_key_comes_back', async () => {
    const [key, setKey] = createRoot(() => createSignal('a'));
    const { client, answered } = mountAnswered(key);

    // With data, the error stays through the refetch that a return to the key starts.
    client.setQueryData(['info', 'a'], info('a1'));
    client.setQueryData(['info', 'b'], info('b1'));
    await calls.fail(0, 'failed a');
    await waitUntil(() => expect(answered.error()).toBe('failed a'));

    setKey('b');
    await calls.fail(1, 'failed b');
    await waitUntil(() => expect(answered.error()).toBe('failed b'));

    setKey('a');
    await waitUntil(() => expect(answered.error()).toBe('failed a'));
    expect(answered.data()?.current).toBe('a1');
    queryTest.expectNothingLeaked();
  });

  it('should_let_the_options_of_a_query_read_another_one_when_it_has_not_answered', async () => {
    const Probe = () => {
      const first = useAnsweredQuery(() => ({
        queryKey: ['info', 'a'] as const,
        queryFn: () => command('a'),
      }));
      const second = useAnsweredQuery(() => ({
        queryKey: ['info', 'after', first.data()?.current] as const,
        queryFn: ({ queryKey }) => command(queryKey[2]!),
        enabled: first.data() !== undefined,
      }));

      return <p>{second.data()?.current ?? 'none'}</p>;
    };

    const { container } = queryTest.mount(() => <Probe />);

    expect(container.textContent).toBe('none');
    await calls.answer(0, info('v1'));
    await calls.answer(1, info('v2'));
    await waitUntil(() => expect(container.textContent).toBe('v2'));
    expect(command.mock.calls).toEqual([['a'], ['v1']]);
    queryTest.expectNothingLeaked();
  });

  describe('with reconcile', () => {
    type Item = { id?: number; name: string };

    const mountItems = <T,>(key: () => string) => {
      let data!: () => T | undefined;

      const Probe = () => {
        ({ data } = useAnsweredQuery<T>(
          () => ({
            queryKey: ['items', key()],
            queryFn: () =>
              Promise.reject(new Error('only read from the cache')),
            enabled: false,
          }),
          { reconcile: 'id' },
        ));

        return <p>{JSON.stringify(data())}</p>;
      };

      const { client, container } = queryTest.mount(() => <Probe />);

      return { client, container, data: () => data() };
    };

    it('should_keep_every_item_and_not_rerun_the_reader_of_an_unchanged_one_when_another_changes', async () => {
      const { client, data } = mountItems<Item[]>(() => 'a');
      const read = vi.fn();

      client.setQueryData(
        ['items', 'a'],
        [
          { id: 1, name: 'a' },
          { id: 2, name: 'b' },
        ],
      );
      await waitUntil(() => expect(data()).toHaveLength(2));
      const [unchanged, changed] = data()!;

      const dispose = createRoot((dispose) => {
        createEffect(() => data()?.[0]?.name, read);

        return dispose;
      });
      flush();
      expect(read).toHaveBeenCalledOnce();

      client.setQueryData(
        ['items', 'a'],
        [
          { id: 1, name: 'a' },
          { id: 2, name: 'B' },
        ],
      );
      await waitUntil(() => expect(data()?.[1]?.name).toBe('B'));

      expect(data()![0]).toBe(unchanged);
      expect(data()![1]).toBe(changed);
      expect(read).toHaveBeenCalledOnce();
      dispose();
      queryTest.expectNothingLeaked();
    });

    it.each<[string, (name: string) => unknown]>([
      ['items_with_ids', (name) => [{ id: 1, name }]],
      ['items_without_ids', (name) => [{ name }]],
      ['a_nested_object', (name) => ({ meta: { name } })],
    ])(
      'should_show_the_data_of_the_key_and_keep_the_cache_when_the_key_comes_back_to_%s',
      async (_, answer) => {
        const [key, setKey] = createRoot(() => createSignal('a'));
        const { client, container } = mountItems(key);
        const shows = (name: string) =>
          waitUntil(() =>
            expect(container.textContent).toBe(JSON.stringify(answer(name))),
          );

        client.setQueryData(['items', 'a'], answer('one'));
        client.setQueryData(['items', 'b'], answer('two'));
        await shows('one');

        setKey('b');
        await shows('two');
        setKey('a');
        await shows('one');
        setKey('b');
        await shows('two');

        expect(client.getQueryData(['items', 'a'])).toEqual(answer('one'));
        expect(client.getQueryData(['items', 'b'])).toEqual(answer('two'));
        queryTest.expectNothingLeaked();
      },
    );
  });
});
