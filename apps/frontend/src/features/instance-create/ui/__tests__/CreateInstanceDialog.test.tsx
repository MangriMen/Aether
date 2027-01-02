import { describe, expect, it, vi } from 'vitest';

import type * as Instance from '@/features/instance';
import type * as Ipc from '@/platform/ipc';

import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const pending = vi.hoisted(() => () => new Promise<never>(() => {}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    minecraftCommands: {
      ...original.minecraftCommands,
      getMinecraftVersionManifest: pending,
      getLoaderVersionManifest: pending,
    },
    instanceCommands: {
      ...original.instanceCommands,
      listImporters: pending,
    },
  };
});

vi.mock('@/features/instance', async (importOriginal) => ({
  ...(await importOriginal<typeof Instance>()),
  useCreateInstance: () => ({ mutate: vi.fn() }),
  useInstances: () => ({ data: () => [] }),
}));

import { CreateInstanceDialog } from '../CreateInstanceDialog';

const queryTest = setupQueryTest();

describe('CreateInstanceDialog', () => {
  it('should_focus_the_name_when_the_dialog_opens', async () => {
    queryTest.mount(() => <CreateInstanceDialog open />);

    await waitUntil(() => {
      const label = document.querySelector<HTMLLabelElement>(
        '[role="dialog"] label',
      );

      expect(label?.textContent).toBe('Name');
      expect(document.activeElement).toBe(label?.control);
    });
  });
});
