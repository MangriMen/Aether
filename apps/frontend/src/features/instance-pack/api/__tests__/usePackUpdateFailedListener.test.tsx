import { flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';
import type * as I18n from '@/shared/i18n';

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
    failed: createFakeEvent<{ instanceId: string; error: unknown }>(),
    update: vi.fn(() => Promise.resolve(0)),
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
      update: ipc.update,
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

const Listener = () => {
  usePackUpdateFailedListener();

  return null;
};

const mountFailed = async (error: unknown) => {
  queryTest.mount(() => (
    <WithRunningInstances>
      <Listener />
      <Toaster />
      <GlobalDialogRenderer />
    </WithRunningInstances>
  ));
  flush();
  ipc.instances.register();
  ipc.failed.register();

  // Not sent again over its own toast: a second one would come up in the middle of the test.
  await waitUntil(() => {
    if (!toast()) {
      ipc.failed.send({ instanceId: 'a', error });
      flush();
    }

    expect(toast()).not.toBeNull();
  });
};

describe('usePackUpdateFailedListener', () => {
  it('should_show_the_words_of_the_plugin_until_the_next_launch', async () => {
    await mountFailed({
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
    });
    // Open already: nothing else tells what to do.
    expect(toast()!.querySelector('pre')?.textContent).toBe(
      'move packwiz.json',
    );

    ipc.instances.send({ event: 'launch_started', instanceId: 'a' });

    await waitUntil(() => expect(toast()).toBeNull());
  });

  it('should_lead_to_the_files_to_download_and_update_with_them', async () => {
    await mountFailed({
      type: 'plugin',
      payload: {
        code: 'MANUAL_DOWNLOADS_NEEDED',
        payload: {
          pluginId: 'packwiz',
          downloads: [
            {
              name: 'Map',
              url: 'https://example.com/map',
              path: 'mods/map.jar',
            },
          ],
          cause: { type: 'unknown', details: 'get them' },
        },
      },
    });

    const showFiles = () =>
      button(toast() ?? document, 'instance.manualDownloads.show');

    const answer = (label: string) =>
      button(document.querySelector('[role="dialog"]')!, label)!.click();

    const openFiles = async () => {
      await waitUntil(() => expect(showFiles()).toBeDefined());
      showFiles()!.click();
      await waitUntil(() =>
        expect(
          document.querySelector('[role="dialog"]')?.textContent,
        ).toContain('mods/map.jar'),
      );
      await waitUntil(() => expect(toast()).toBeNull());
    };

    await openFiles();
    answer('common.close');
    // The toast is back: nothing else leads to the files.
    await waitUntil(() => expect(toast()).not.toBeNull());
    await waitUntil(() =>
      expect(document.querySelector('[role="dialog"]')).toBeNull(),
    );
    expect(ipc.update).not.toHaveBeenCalled();

    await openFiles();
    answer('instance.packInterruptedContinue');

    await waitUntil(() =>
      expect(ipc.update).toHaveBeenCalledExactlyOnceWith('a', null, null),
    );
  });
});
