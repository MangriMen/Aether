import { flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';
import type * as I18n from '@/shared/i18n';

import { Toaster } from '@/shared/ui-kit';
import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const ipc = await vi.hoisted(async () => {
  const { createFakeEvent } = await import('@/test/fakeEvent');

  return {
    instances: createFakeEvent<{ event: string; instanceId: string }>(),
    failed: createFakeEvent<{ instanceId: string; error: unknown }>(),
  };
});

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    instanceEvents: {
      instanceEventDto: ipc.instances.event,
      packUpdateFailedEventDto: ipc.failed.event,
    },
    instanceCommands: {
      ...original.instanceCommands,
      list: () => Promise.resolve([{ id: 'a', name: 'Cool Pack' }]),
    },
  };
});

vi.mock('@/shared/i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof I18n>()),
  useTranslation: () => [
    {
      t: (key: string, args?: { name?: string }) =>
        args?.name ? `${key}: ${args.name}` : key,
      locale: () => 'en',
    },
  ],
}));

import { usePackUpdateFailedListener } from '../usePackUpdateFailedListener';

const queryTest = setupQueryTest();

const TITLE = 'instance.updateBeforeLaunchError: Cool Pack';

const toast = () =>
  [...document.querySelectorAll('[role="status"]')].find((element) =>
    element.textContent.includes(TITLE),
  ) ?? null;

describe('usePackUpdateFailedListener', () => {
  it('should_show_the_words_of_the_plugin_until_the_next_launch', async () => {
    queryTest.mount(() => {
      usePackUpdateFailedListener();

      return <Toaster />;
    });
    flush();
    ipc.instances.register();
    ipc.failed.register();

    await waitUntil(() => {
      ipc.failed.send({
        instanceId: 'a',
        error: {
          type: 'plugin',
          payload: {
            code: 'FUNCTION_CALL_FAILED',
            payload: {
              functionName: 'handle_event',
              pluginId: 'packwiz',
              reason: {
                code: 'PLUGIN',
                payload: {
                  cause: { type: 'unknown', details: 'move packwiz.json' },
                },
              },
            },
          },
        },
      });
      flush();
      expect(toast()).not.toBeNull();
    });
    // Open already: nothing else tells what to do.
    expect(toast()!.querySelector('pre')?.textContent).toBe(
      'move packwiz.json',
    );

    ipc.instances.send({ event: 'launch_started', instanceId: 'a' });

    await waitUntil(() => expect(toast()).toBeNull());
  });
});
