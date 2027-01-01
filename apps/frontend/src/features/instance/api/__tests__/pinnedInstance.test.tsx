import { describe, expect, it, vi } from 'vitest';

import { newQueryClient, setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  pin: vi.fn(async () => null),
  unpin: vi.fn(async () => null),
}));

vi.mock('@/platform/ipc', () => ({ instanceCommands: commands }));

import { instanceKeys } from '../instanceQueryKeys';
import { useSetInstancePinned } from '../pinnedInstance';

const { mount } = setupQueryTest();

describe('useSetInstancePinned', () => {
  it('should cache the new pin when nothing reads it', async () => {
    const client = newQueryClient();
    client.setQueryData(instanceKeys.pinned(), 'a');
    let mutation!: ReturnType<typeof useSetInstancePinned>;

    mount(() => {
      mutation = useSetInstancePinned();
      return null;
    }, client);
    const cached = () => client.getQueryData(instanceKeys.pinned());

    /** Resolves once the change is over. */
    const setPinned = async (id: string, isPinned: boolean) => {
      void mutation.mutate({ id, isPinned });
      await waitUntil(() => expect(client.isMutating()).toBe(0));
    };

    await setPinned('b', true);
    expect(cached()).toBe('b');

    // A late "Unpin" of the one pinned before leaves the pin of another.
    await setPinned('a', false);
    expect(cached()).toBe('b');

    await setPinned('b', false);
    expect(cached()).toBeNull();
  });
});
