import { createRoot, createSignal, flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as InstanceFeature from '@/features/instance';
import type * as Ipc from '@/platform/ipc';
import type * as I18n from '@/shared/i18n';

import { GlobalDialogRenderer } from '@/shared/dialogs';
import { Toaster } from '@/shared/ui-kit';
import { button } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const ipc = await vi.hoisted(async () => {
  const { createFakeEvent } = await import('@/test/fakeEvent');

  return {
    instances: createFakeEvent<{ event: string; instanceId: string }>(),
    waiting: createFakeEvent<{
      instanceId: string;
      gameVersion: string;
      modLoader: string;
    }>(),
    update: vi.fn(() => Promise.resolve(0)),
  };
});

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    instanceEvents: {
      instanceEventDto: ipc.instances.event,
      packGameWaitingEventDto: ipc.waiting.event,
    },
    instanceCommands: {
      ...original.instanceCommands,
      list: () => Promise.resolve([{ id: 'a', name: 'Cool Pack' }]),
      get: () =>
        Promise.resolve({ id: 'a', gameVersion: '1.20.1', loader: 'forge' }),
      listOptionalFilesOfInstance: () =>
        Promise.resolve({ game: null, files: [] }),
      update: ipc.update,
    },
  };
});

const [isRunning, setIsRunning] = createRoot(() => createSignal(false));

vi.mock('@/features/instance', async (importOriginal) => ({
  ...(await importOriginal<typeof InstanceFeature>()),
  useRunningInstancesContext: () => [
    {},
    { get: () => ({ isRunning: isRunning(), isLoading: false }) },
  ],
}));

vi.mock('@/shared/i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof I18n>()),
  useTranslation: () => [
    {
      t: (key: string, args?: { game?: string }) =>
        args?.game ? `${key}: ${args.game}` : key,
      locale: () => 'en',
    },
  ],
}));

import { getWaitingGame, setWaitingGame } from '../../model/waitingGame';
import { usePackGameWaitingListener } from '../usePackGameWaitingListener';

const queryTest = setupQueryTest();

const GAME = 'Minecraft 1.21.4 (NeoForge)';

/** The toasts are global: the one about an error may be up beside it. */
const toast = () =>
  [...document.querySelectorAll('[role="status"]')].find((element) =>
    element.textContent.includes(GAME),
  ) ?? null;
const dialog = () =>
  document.querySelector('[role="dialog"], [role="alertdialog"]');

const updateButton = (root: Element | null) => button(root!, 'common.update')!;

const mountWaiting = async () => {
  queryTest.mount(() => {
    usePackGameWaitingListener();

    return (
      <>
        <Toaster />
        <GlobalDialogRenderer />
      </>
    );
  });
  flush();
  ipc.instances.register();
  ipc.waiting.register();
  // Sent until the listener is there to hear it, and once more would be another toast.
  await waitUntil(() => {
    ipc.waiting.send({
      instanceId: 'a',
      gameVersion: '1.21.4',
      modLoader: 'neoforge',
    });
    flush();
    expect(getWaitingGame('a')).toBeDefined();
  });
  await waitUntil(() => expect(toast()).not.toBeNull());
};

describe('usePackGameWaitingListener', () => {
  beforeEach(() => {
    ipc.update.mockClear();
    setIsRunning(false);
    setWaitingGame('a', undefined);
    flush();
  });

  it('should_update_once_allowed_when_the_game_is_over', async () => {
    setIsRunning(true);
    flush();
    await mountWaiting();
    expect(updateButton(toast()).disabled).toBe(true);

    setIsRunning(false);
    flush();
    updateButton(toast()).click();
    await waitUntil(() => expect(dialog()?.textContent).toContain(GAME));
    expect(ipc.update).not.toHaveBeenCalled();
    updateButton(dialog()).click();

    await waitUntil(() =>
      expect(ipc.update).toHaveBeenCalledExactlyOnceWith('a', null, null),
    );
    await waitUntil(() => {
      expect(toast()).toBeNull();
      expect(getWaitingGame('a')).toBeUndefined();
    });
  });

  it('should_keep_the_game_but_no_toast_when_the_update_fails', async () => {
    ipc.update.mockRejectedValueOnce(new Error('failed'));
    await mountWaiting();

    updateButton(toast()).click();
    await waitUntil(() => expect(dialog()).not.toBeNull());
    updateButton(dialog()).click();

    await waitUntil(() => expect(ipc.update).toHaveBeenCalledOnce());
    await waitUntil(() => expect(toast()).toBeNull());
    expect(getWaitingGame('a')?.gameVersion).toBe('1.21.4');
  });

  it('should_forget_the_game_when_the_instance_is_launched_again', async () => {
    await mountWaiting();
    expect(getWaitingGame('a')).toEqual({
      gameVersion: '1.21.4',
      modLoader: 'neoforge',
    });

    ipc.instances.send({ event: 'launch_started', instanceId: 'a' });

    await waitUntil(() => {
      expect(toast()).toBeNull();
      expect(getWaitingGame('a')).toBeUndefined();
    });
  });
});
