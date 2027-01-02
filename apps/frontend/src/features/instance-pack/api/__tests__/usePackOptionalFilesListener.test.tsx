import { flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { GlobalDialogRenderer } from '@/shared/dialogs';
import { Toaster } from '@/shared/ui-kit';
import { button } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';
import { WithRunningInstances } from '@/test/WithRunningInstances';

const ipc = await vi.hoisted(async () => {
  const { createFakeEvent } = await import('@/test/fakeEvent');

  return {
    instances: createFakeEvent<{ event: string; instanceId: string }>(),
    taken: createFakeEvent<{ instanceId: string; count: number }>(),
  };
});

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    instanceEvents: {
      instanceEventDto: ipc.instances.event,
      packOptionalFilesEventDto: ipc.taken.event,
    },
    instanceCommands: {
      ...original.instanceCommands,
      list: () => Promise.resolve([{ id: 'a', name: 'Cool Pack' }]),
      get: () =>
        Promise.resolve({ id: 'a', gameVersion: '1.21', loader: 'fabric' }),
      listOptionalFilesOfInstance: () =>
        Promise.resolve({
          game: null,
          files: [
            { id: 'map', name: 'Map', defaultEnabled: true, isNew: false },
          ],
        }),
    },
  };
});

import { usePackOptionalFilesListener } from '../usePackOptionalFilesListener';

const queryTest = setupQueryTest();

const TITLE = 'New optional mods in the modpack: 2';

const toast = () =>
  [...document.querySelectorAll('[role="status"]')].find((element) =>
    element.textContent.includes(TITLE),
  ) ?? null;

describe('usePackOptionalFilesListener', () => {
  it('should_offer_the_choice_until_the_next_launch', async () => {
    const Listener = () => {
      usePackOptionalFilesListener();

      return null;
    };

    queryTest.mount(() => (
      <WithRunningInstances>
        <Listener />
        <Toaster />
        <GlobalDialogRenderer />
      </WithRunningInstances>
    ));
    flush();
    ipc.instances.register();
    ipc.taken.register();
    await waitUntil(() => {
      ipc.taken.send({ instanceId: 'a', count: 2 });
      flush();
      expect(toast()).not.toBeNull();
    });

    button(toast()!, 'Choose')!.click();
    await waitUntil(() =>
      expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
        'Map',
      ),
    );

    ipc.instances.send({ event: 'launch_started', instanceId: 'a' });

    await waitUntil(() => expect(toast()).toBeNull());
  });
});
