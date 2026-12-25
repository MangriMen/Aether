import { QueryClient } from '@tanstack/solid-query';
import { createSignal, flush, For } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  listContents: vi.fn(),
  checkCompatibility: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  instanceCommands: commands,
}));

import {
  useCheckCompatibility,
  useInstancesContents,
  usePrefetchCompatibility,
} from '../contentQueries';

const listCalls = deferredCalls(commands.listContents);
const checkCalls = deferredCalls(commands.checkCompatibility);
const queryTest = setupQueryTest();

const contents = (name: string) => ({
  [`mods/${name}.jar`]: { fileName: `${name}.jar` },
});

const mountContents = (initial: string[]) => {
  const [ids, setIds] = createSignal(initial);

  const View = () => {
    const all = useInstancesContents(ids);

    return (
      <For each={all()}>
        {(entry) => (
          <p>
            {entry.instanceId}:{Object.keys(entry.data() ?? {}).join()};
          </p>
        )}
      </For>
    );
  };

  return { ...queryTest.mount(() => <View />), setIds };
};

describe('useInstancesContents', () => {
  it('should_list_the_instances_with_one_call', async () => {
    const { container } = mountContents(['a', 'b']);

    await listCalls.answer(0, { a: contents('one'), b: contents('two') });
    await waitUntil(() =>
      expect(container.textContent).toBe('a:mods/one.jar;b:mods/two.jar;'),
    );

    expect(listCalls.count).toBe(1);
    expect(commands.listContents).toHaveBeenCalledWith(['a', 'b']);
    queryTest.expectNothingLeaked();
  });

  it('should_keep_each_answer_with_its_instance_when_one_is_removed_during_a_refetch', async () => {
    const { client, container, setIds } = mountContents(['a', 'b', 'c']);

    await listCalls.answer(0, {
      a: contents('one'),
      b: contents('two'),
      c: contents('three'),
    });
    await waitUntil(() => expect(container.textContent).toContain('three'));

    void client.refetchQueries();
    await waitUntil(() => expect(listCalls.count).toBe(2));
    setIds(['a', 'c']);
    flush();

    expect(container.textContent).toBe('a:mods/one.jar;c:mods/three.jar;');

    await listCalls.answer(1, {
      a: contents('one'),
      b: contents('two'),
      c: contents('new'),
    });
    await waitUntil(() =>
      expect(container.textContent).toBe('a:mods/one.jar;c:mods/new.jar;'),
    );
    queryTest.expectNothingLeaked();
  });
});

describe('useCheckCompatibility', () => {
  it('should_wait_for_nothing_without_instances_and_answer_each_new_key_anew', async () => {
    const [ids, setIds] = createSignal<string[]>([]);

    const View = () => {
      const check = useCheckCompatibility(
        ids,
        () =>
          ({
            providerId: { pluginId: 'p', capabilityId: 'c' },
            contentItem: { id: 'item' },
          }) as never,
      );

      return (
        <p>
          {check.isLoading() ? 'loading' : 'idle'}:
          {Object.keys(check.data() ?? {}).join()}
        </p>
      );
    };

    const { container } = queryTest.mount(() => <View />);

    expect(container.textContent).toBe('idle:');

    setIds(['a']);
    flush();
    await checkCalls.answer(0, { a: { isCompatible: true } });
    await waitUntil(() => expect(container.textContent).toBe('idle:a'));

    setIds(['a', 'b']);
    flush();
    // At once: a frame that does not load yet would show the instances as not compatible.
    expect(container.textContent).toBe('loading:');

    await checkCalls.answer(1, {
      a: { isCompatible: true },
      b: { isCompatible: false },
    });
    await waitUntil(() => expect(container.textContent).toBe('idle:a,b'));
    queryTest.expectNothingLeaked();
  });

  it('should_ask_for_nothing_when_no_provider_is_chosen', async () => {
    const params = { providerId: undefined, contentItem: { id: 'item' } };
    let prefetch!: ReturnType<typeof usePrefetchCompatibility>;

    const View = () => {
      prefetch = usePrefetchCompatibility();
      const check = useCheckCompatibility(
        () => ['a'],
        () => params as never,
      );

      return <p>{check.isLoading() ? 'loading' : 'idle'}</p>;
    };

    const { container } = queryTest.mount(() => <View />);

    expect(container.textContent).toBe('idle');

    await prefetch(['a'], params as never);

    expect(checkCalls.count).toBe(0);
    queryTest.expectNothingLeaked();
  });

  // The instance may have another game version or loader since the last answer.
  it('should_check_anew_before_each_opening_of_the_dialog', async () => {
    const params = {
      providerId: { pluginId: 'p', capabilityId: 'c' },
      contentItem: { id: 'item' },
    };
    let prefetch!: ReturnType<typeof usePrefetchCompatibility>;

    const View = () => {
      prefetch = usePrefetchCompatibility();

      return null;
    };

    // As in the app, where an answer counts as fresh for a while.
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 5 * 60 * 1000 } },
    });
    queryTest.mount(() => <View />, client);
    await waitUntil(() => expect(prefetch).toBeDefined());

    const first = prefetch(['a'], params as never);
    await checkCalls.answer(0, {});
    await first;

    const second = prefetch(['a'], params as never);
    await checkCalls.answer(1, {});
    await second;

    queryTest.expectNothingLeaked();
  });
});
