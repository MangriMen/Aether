import { flush } from 'solid-js';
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

  it('should_keep_the_name_and_the_cube_when_the_import_tab_was_visited', async () => {
    queryTest.mount(() => <CreateInstanceDialog open />);

    const dialog = () => document.querySelector('[role="dialog"]')!;
    const tab = (text: string) =>
      [...dialog().querySelectorAll<HTMLElement>('[role="tab"]')].find(
        (element) => element.textContent === text,
      )!;
    // The first one is the panel's; without WebGL the color is what shows of a cube.
    const cube = () =>
      dialog().querySelector<HTMLElement>('[data-world-fallback]')!;
    const name = () => dialog().querySelector('input')!;

    await waitUntil(() => expect(name()).not.toBeNull());
    name().value = 'My pack';
    name().dispatchEvent(new InputEvent('input', { bubbles: true }));
    flush();

    const color = cube().style.backgroundColor;

    tab('Import').click();
    flush();

    expect(dialog().textContent).toContain('Instance from a file');

    tab('From scratch').click();
    flush();

    expect(dialog().textContent).not.toContain('Instance from a file');
    expect(name().value).toBe('My pack');
    expect(cube().style.backgroundColor).toBe(color);
  });
});
