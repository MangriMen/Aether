import { render } from '@solidjs/web';
import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { afterEach, describe, expect, it, vi } from 'vitest';

const list = vi.hoisted(() => vi.fn());

vi.mock('@/platform/ipc', () => ({ instanceCommands: { list } }));

import { instanceKeys } from '../instanceQueryKeys';
import { useInstanceName } from '../useInstanceName';

let dispose: (() => void) | undefined;

const mount = (client = new QueryClient()) => {
  let nameOf!: ReturnType<typeof useInstanceName>;

  const Probe = () => {
    nameOf = useInstanceName();

    return null;
  };

  dispose = render(
    () => (
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>
    ),
    document.createElement('div'),
  );

  return nameOf;
};

afterEach(() => dispose?.());

describe('useInstanceName', () => {
  it('should_give_the_name_of_a_listed_instance', async () => {
    list.mockResolvedValue([{ id: 'a', name: 'My pack' }]);

    await expect(mount()('a')).resolves.toBe('My pack');
  });

  it('should_fall_back_to_the_id_when_the_list_cannot_be_read', async () => {
    list.mockRejectedValue(new Error('no list'));

    await expect(mount()('a')).resolves.toBe('a');
  });

  it('should_keep_the_name_of_an_old_list_that_cannot_be_read_again', async () => {
    const client = new QueryClient();
    client.setQueryData(instanceKeys.list(), [{ id: 'a', name: 'My pack' }]);
    await client.invalidateQueries({ queryKey: instanceKeys.list() });
    list.mockRejectedValue(new Error('no list'));

    await expect(mount(client)('a')).resolves.toBe('My pack');
  });
});
