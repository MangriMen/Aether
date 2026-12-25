import { flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import type { Instance } from '@/features/instance';
import type * as Ipc from '@/platform/ipc';

import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  install: vi.fn(() => new Promise<null>(() => {})),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    instanceCommands: { ...original.instanceCommands, ...commands },
  };
});

import { NotInstalledNotice } from '../NotInstalledNotice';

const queryTest = setupQueryTest();

describe('NotInstalledNotice', () => {
  it('should_install_the_instance_once_however_often_it_is_clicked', async () => {
    const instance = { id: 'b', installStage: 'not_installed' } as Instance;
    const { container } = queryTest.mount(() => (
      <NotInstalledNotice instance={instance} />
    ));
    const button = container.querySelector('button')!;

    button.click();
    flush();
    await waitUntil(() => expect(button.disabled).toBe(true));
    button.click();
    flush();

    expect(commands.install).toHaveBeenCalledExactlyOnceWith('b', false);
  });
});
