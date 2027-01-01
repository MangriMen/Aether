import { describe, expect, it, vi } from 'vitest';

import { newQueryClient, setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  listGroups: vi.fn(async () => [
    { id: 'main', name: 'Main', instanceIds: [] },
  ]),
}));

vi.mock('@/platform/ipc', () => ({ instanceCommands: commands }));

import { instanceKeys } from '@/features/instance';

import { useInstanceGroups } from '../instanceGroups';

const { mount, unmountAll } = setupQueryTest();

describe('useInstanceGroups', () => {
  it('should_keep_the_answer_when_nothing_reads_it', async () => {
    const client = newQueryClient();
    mount(() => {
      useInstanceGroups();
      return null;
    }, client);
    await waitUntil(() =>
      expect(client.getQueryData(instanceKeys.groups())).toBeDefined(),
    );

    vi.useFakeTimers();
    unmountAll();
    vi.advanceTimersByTime(60 * 60 * 1000);
    vi.useRealTimers();

    expect(client.getQueryData(instanceKeys.groups())).toBeDefined();
  });
});
