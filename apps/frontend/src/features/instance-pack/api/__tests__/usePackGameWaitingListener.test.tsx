import { createRoot, createSignal, flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as InstanceFeature from '@/features/instance';
import type * as Ipc from '@/platform/ipc';
import type * as I18n from '@/shared/i18n';

import { GlobalDialogRenderer } from '@/shared/dialogs';
import { Toaster } from '@/shared/ui-kit';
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

import { getWaitingGame } from '../../model/waitingGame';
import { usePackGameWaitingListener } from '../usePackGameWaitingListener';

const queryTest = setupQueryTest();

const GAME = 'Minecraft 1.21.4 (NeoForge)';

const toast = () => document.querySelector('[role="status"]');
const dialog = () =>
  document.querySelector('[role="dialog"], [role="alertdialog"]');

const buttonIn = (parent: Element | null, text: string) =>
  [...(parent?.querySelectorAll('button') ?? [])].find(
    (button) => button.textContent === text,
  )!;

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
  await waitUntil(() => {
    ipc.waiting.send({
      instanceId: 'a',
      gameVersion: '1.21.4',
      modLoader: 'neoforge',
    });
    expect(toast()?.textContent).toContain(GAME);
  });
};

describe('usePackGameWaitingListener', () => {
  beforeEach(() => {
    ipc.update.mockClear();
    setIsRunning(false);
    flush();
  });

  it('should_update_once_allowed_when_the_game_is_over', async () => {
    setIsRunning(true);
    flush();
    await mountWaiting();
    expect(buttonIn(toast(), 'common.update').disabled).toBe(true);

    setIsRunning(false);
    flush();
    buttonIn(toast(), 'common.update').click();
    await waitUntil(() => expect(dialog()?.textContent).toContain(GAME));
    expect(ipc.update).not.toHaveBeenCalled();
    buttonIn(dialog(), 'common.update').click();

    await waitUntil(() =>
      expect(ipc.update).toHaveBeenCalledExactlyOnceWith('a', null),
    );
    await waitUntil(() => {
      expect(toast()).toBeNull();
      expect(getWaitingGame('a')).toBeUndefined();
    });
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
