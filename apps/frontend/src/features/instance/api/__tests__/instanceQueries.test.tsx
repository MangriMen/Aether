import { createRenderEffect, createSignal, For } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import type { InstanceDto } from '@/platform/bindings/instance';
import type * as Ipc from '@/platform/ipc';

import {
  deferredCalls,
  newQueryClient,
  setupQueryTest,
} from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  list: vi.fn(),
  get: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    instanceCommands: { ...original.instanceCommands, ...commands },
  };
});

import { useInstance, useInstances } from '../instanceQueries';
import { instanceKeys } from '../instanceQueryKeys';

const list = deferredCalls<InstanceDto[]>(commands.list);
const get = deferredCalls<InstanceDto>(commands.get);
const queryTest = setupQueryTest();

const dto = (id: string, name = id) =>
  ({ id, name, timePlayed: '0' }) as InstanceDto;

const mountInstance = (id: string | undefined, client = newQueryClient()) => {
  let instance: ReturnType<typeof useInstance> | undefined;

  const Probe = () => {
    instance = useInstance(() => id);

    return <p>{instance.data()?.name ?? 'none'}</p>;
  };

  const { container } = queryTest.mount(() => <Probe />, client);

  return { client, container, instance: instance! };
};

describe('useInstances', () => {
  it('should_keep_the_row_of_an_instance_that_changed', async () => {
    const Probe = () => {
      const instances = useInstances();

      return (
        <ul>
          <For each={instances.data()}>
            {(instance) => <li>{instance.name}</li>}
          </For>
        </ul>
      );
    };

    const { client, container } = queryTest.mount(() => <Probe />);

    await list.answer(0, [dto('a', 'Alpha')]);
    await waitUntil(() => expect(container.textContent).toBe('Alpha'));
    const row = container.querySelector('li');

    void client.invalidateQueries({ queryKey: instanceKeys.list() });
    await list.answer(1, [dto('a', 'Renamed')]);
    await waitUntil(() => expect(container.textContent).toBe('Renamed'));

    expect(container.querySelector('li')).toBe(row);
    expect(client.getQueryData(instanceKeys.list())).toEqual([
      dto('a', 'Renamed'),
    ]);
    queryTest.expectNothingLeaked();
  });
});

describe('useInstance', () => {
  it('should_take_the_instance_from_the_list_without_asking_for_it', async () => {
    const { container, instance } = mountInstance('a');

    expect(instance.isLoading()).toBe(true);
    await list.answer(0, [dto('a', 'Alpha')]);
    await waitUntil(() => expect(container.textContent).toBe('Alpha'));

    expect(instance.isLoading()).toBe(false);
    expect(get.count).toBe(0);
    queryTest.expectNothingLeaked();
  });

  it('should_ask_for_an_instance_the_list_does_not_have', async () => {
    const { container, instance } = mountInstance('b');

    await list.answer(0, [dto('a')]);
    await waitUntil(() => expect(instance.isLoading()).toBe(true));
    await get.answer(0, dto('b', 'Beta'));

    await waitUntil(() => expect(container.textContent).toBe('Beta'));
    queryTest.expectNothingLeaked();
  });

  it('should_say_it_loads_from_the_moment_the_list_answers_without_the_instance', async () => {
    const idle: boolean[] = [];

    const Probe = () => {
      const instance = useInstance(() => 'b');

      // A render effect sees what the DOM sees.
      createRenderEffect(
        () => !instance.data() && !instance.isLoading() && !instance.isFailed(),
        (isIdle) => {
          idle.push(isIdle);
        },
      );

      return null;
    };

    queryTest.mount(() => <Probe />);

    await list.answer(0, [dto('a')]);
    await get.answer(0, dto('b'));
    await waitUntil(() => expect(idle.length).toBeGreaterThan(0));

    expect(idle).not.toContain(true);
  });

  it('should_tell_a_missing_instance_apart_from_a_failed_load', async () => {
    const { instance } = mountInstance('b');

    await list.answer(0, []);
    await get.fail(0, { type: 'instance', payload: { code: 'NOT_FOUND' } });
    await waitUntil(() => expect(instance.isNotFound()).toBe(true));
    expect(instance.isFailed()).toBe(false);

    instance.refetch();
    await get.fail(1);
    await waitUntil(() => {
      expect(instance.isFailed()).toBe(true);
      expect(instance.isNotFound()).toBe(false);
    });
    queryTest.expectNothingLeaked();
  });

  it('should_not_call_an_instance_missing_while_the_list_has_it', async () => {
    const { client, instance } = mountInstance('b');

    await list.answer(0, []);
    await get.fail(0, { type: 'instance', payload: { code: 'NOT_FOUND' } });
    await waitUntil(() => expect(instance.isNotFound()).toBe(true));

    void client.invalidateQueries({ queryKey: instanceKeys.list() });
    await list.answer(1, [dto('b', 'Beta')]);
    await waitUntil(() => expect(instance.data()?.name).toBe('Beta'));

    expect(instance.isNotFound()).toBe(false);
    queryTest.expectNothingLeaked();
  });

  it('should_not_be_failed_while_the_instance_is_fetched_after_a_failed_list', async () => {
    const seen: boolean[] = [];
    let instance: ReturnType<typeof useInstance> | undefined;

    const Probe = () => {
      instance = useInstance(() => 'b');

      createRenderEffect(
        () => instance!.isFailed(),
        (isFailed) => {
          seen.push(isFailed);
        },
      );

      return null;
    };

    queryTest.mount(() => <Probe />);

    await list.fail(0);
    await get.answer(0, dto('b', 'Beta'));
    await waitUntil(() => expect(instance!.data()?.name).toBe('Beta'));

    expect(seen).not.toContain(true);
    queryTest.expectNothingLeaked();
  });

  it('should_leave_the_query_alone_when_what_the_id_is_read_from_changes', async () => {
    const [url, setUrl] = createSignal(
      { id: 'b', provider: '' },
      { ownedWrite: true },
    );

    const Probe = () => {
      useInstance(() => url().id);

      return null;
    };

    const { client } = queryTest.mount(() => <Probe />);

    await list.answer(0, []);
    await get.answer(0, dto('b'));
    await waitUntil(() => expect(client.isFetching()).toBe(0));

    const events: string[] = [];
    client.getQueryCache().subscribe((event) => events.push(event.type));
    setUrl({ id: 'b', provider: 'modrinth' });
    // query-core tells the cache listeners in a later task.
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(events).not.toContain('observerOptionsUpdated');
    queryTest.expectNothingLeaked();
  });

  it('should_wait_for_nothing_without_an_id', async () => {
    const { container, instance } = mountInstance(undefined);

    await list.answer(0, [dto('a')]);
    await waitUntil(() => expect(instance.isFetching()).toBe(false));

    expect(instance.isLoading()).toBe(false);
    expect(container.textContent).toBe('none');
    expect(get.count).toBe(0);
    queryTest.expectNothingLeaked();
  });
});
