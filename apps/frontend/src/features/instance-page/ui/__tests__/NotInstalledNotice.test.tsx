import { flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Instance } from '@/features/instance';
import type * as Ipc from '@/platform/ipc';

import { button, buttonNames } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';
import { WithRunningInstances } from '@/test/WithRunningInstances';

const commands = vi.hoisted(() => ({
  install: vi.fn(() => new Promise<null>(() => {})),
  update: vi.fn(() => new Promise<null>(() => {})),
  get: vi.fn(() =>
    Promise.resolve({
      id: 'b',
      name: 'Cool Pack',
      gameVersion: '1.21',
      loader: 'fabric',
    }),
  ),
  listOptionalFilesOfInstance: vi.fn(() =>
    Promise.resolve({ game: null, files: [] }),
  ),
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

const mount = (packPending: boolean) => {
  const instance = {
    id: 'b',
    installStage: 'not_installed',
    packPending,
  } as Instance;
  const { container } = queryTest.mount(() => (
    <WithRunningInstances>
      <NotInstalledNotice instance={instance} />
    </WithRunningInstances>
  ));

  return container;
};

const mountInterrupted = () => {
  const container = mount(true);

  return {
    gameOnly: button(container, 'Install only the game')!,
    goOn: button(container, 'Continue')!,
  };
};

describe('NotInstalledNotice', () => {
  beforeEach(() => {
    commands.install.mockClear();
    commands.update.mockClear();
  });

  it('should_install_the_instance_once_however_often_it_is_clicked', async () => {
    const container = mount(false);
    const install = button(container, 'Install')!;

    expect(buttonNames(container)).toEqual(['Install']);
    install.click();
    flush();
    await waitUntil(() => expect(install.disabled).toBe(true));
    install.click();
    flush();

    expect(commands.install).toHaveBeenCalledExactlyOnceWith('b', false);
    expect(commands.update).not.toHaveBeenCalled();
  });

  it('should_go_on_with_the_pack_once_when_its_install_was_interrupted', async () => {
    const { gameOnly, goOn } = mountInterrupted();

    goOn.click();
    flush();
    await waitUntil(() => expect(goOn.disabled).toBe(true));
    expect(gameOnly.disabled).toBe(true);
    goOn.click();
    gameOnly.click();
    flush();

    await waitUntil(() =>
      expect(commands.update).toHaveBeenCalledExactlyOnceWith('b', null, null),
    );
    expect(commands.install).not.toHaveBeenCalled();
  });

  it('should_install_only_the_game_when_the_pack_is_done_without', async () => {
    const { gameOnly, goOn } = mountInterrupted();

    gameOnly.click();
    flush();
    await waitUntil(() => expect(gameOnly.disabled).toBe(true));
    expect(goOn.disabled).toBe(true);
    goOn.click();
    flush();

    expect(commands.install).toHaveBeenCalledExactlyOnceWith('b', false);
    expect(commands.update).not.toHaveBeenCalled();
  });
});
