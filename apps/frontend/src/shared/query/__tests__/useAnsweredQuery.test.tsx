import { createEffect, createRoot, createSignal, flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import { deferredCalls, setupQueryTest } from '../../../test/queryTest';
import { waitUntil } from '../../../test/waitUntil';
import { useAnsweredQuery } from '../useAnsweredQuery';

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
    await calls.answer(1, info('v1'));
    await waitUntil(() => expect(container.textContent).toBe('v1'));
    queryTest.expectNothingLeaked();
  });

  it('should_keep_the_answer_through_a_refetch_and_its_failure', async () => {
    const { client, container, answered } = mountAnswered(() => 'a');

    await calls.answer(0, info('v1'));
    await waitUntil(() => expect(container.textContent).toBe('v1'));

    void client.refetchQueries({ queryKey: ['info'] });
    await waitUntil(() => expect(answered.query.isFetching).toBe(true));
    expect(container.textContent).toBe('v1');

    await calls.fail(1);
    await waitUntil(() => expect(answered.query.isRefetchError).toBe(true));
    expect(answered.data()?.current).toBe('v1');
    queryTest.expectNothingLeaked();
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
    await waitUntil(() => expect(answered.query.isFetching).toBe(true));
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
});
