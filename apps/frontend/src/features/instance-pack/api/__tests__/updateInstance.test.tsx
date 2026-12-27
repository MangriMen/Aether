import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

import type { ShowPackFilesLeftParams } from '../../ui/showPackFilesLeft';

const commands = vi.hoisted(() => ({
  list: vi.fn(() => Promise.resolve([{ id: 'a', name: 'Cool Pack' }])),
  update: vi.fn<() => Promise<number>>(),
}));

const showPackFilesLeft = vi.hoisted(() =>
  vi.fn<(params: ShowPackFilesLeftParams) => void>(),
);

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    instanceCommands: { ...original.instanceCommands, ...commands },
  };
});

vi.mock('../../ui/showPackFilesLeft', () => ({ showPackFilesLeft }));

import { useUpdateInstance } from '../updateInstance';

const queryTest = setupQueryTest();

const update = async () => {
  let run: (() => Promise<unknown>) | undefined;

  queryTest.mount(() => {
    const { mutate } = useUpdateInstance();

    run = () => mutate({ id: 'a' });

    return null;
  });
  await run!();
};

describe('useUpdateInstance', () => {
  beforeEach(() => {
    showPackFilesLeft.mockClear();
  });

  it('should_tell_of_the_files_when_the_update_left_a_choice', async () => {
    commands.update.mockResolvedValue(2);

    await update();

    await waitUntil(() => expect(showPackFilesLeft).toHaveBeenCalledOnce());
    expect(showPackFilesLeft.mock.calls[0]![0]).toMatchObject({
      instanceId: 'a',
      instanceName: 'Cool Pack',
      count: 2,
    });
  });

  it('should_stay_silent_when_the_update_left_no_choice', async () => {
    commands.update.mockResolvedValue(0);

    await update();

    expect(commands.list).not.toHaveBeenCalled();
    expect(showPackFilesLeft).not.toHaveBeenCalled();
  });
});
