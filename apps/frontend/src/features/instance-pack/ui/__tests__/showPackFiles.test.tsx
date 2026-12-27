import { flush } from 'solid-js';
import { expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';
import type { TFunction } from '@/shared/i18n';

import { RunningInstancesContext } from '@/features/instance';
import { GlobalDialogRenderer } from '@/shared/dialogs';
import { Toaster } from '@/shared/ui-kit';
import { setupQueryTest } from '@/test/queryTest';
import { runningInstancesValue } from '@/test/runningInstances';
import { waitUntil } from '@/test/waitUntil';

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    instanceCommands: {
      ...original.instanceCommands,
      listPackFiles: () => Promise.resolve([]),
    },
  };
});

import { showPackFiles, showPackFilesLeft } from '../showPackFiles';

const queryTest = setupQueryTest();

const toasts = () =>
  [...document.querySelectorAll('[role="status"]')].map(
    (toast) => toast.textContent,
  );

const t = ((key: string) => key) as unknown as TFunction;

it('should_close_the_message_of_the_instance_when_its_files_are_opened', async () => {
  queryTest.mount(() => (
    <RunningInstancesContext value={runningInstancesValue({ instances: {} })}>
      <Toaster />
      <GlobalDialogRenderer />
    </RunningInstancesContext>
  ));
  showPackFilesLeft({ instanceId: 'a', instanceName: 'Pack A', count: 1, t });
  showPackFilesLeft({ instanceId: 'b', instanceName: 'Pack B', count: 1, t });
  await waitUntil(() => expect(toasts()).toHaveLength(2));

  showPackFiles('a');
  flush();

  await waitUntil(() => {
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(toasts()).toEqual([expect.stringContaining('Pack B')]);
  });
});
