import { flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { GlobalDialogRenderer } from '@/shared/dialogs';
import { button } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';
import { letMutationsRun, waitUntil } from '@/test/waitUntil';
import { WithRunningInstances } from '@/test/WithRunningInstances';

import type { ShowPackFilesLeftParams } from '../../ui/showPackFiles';

const commands = vi.hoisted(() => ({
  list: vi.fn(() => Promise.resolve([{ id: 'a', name: 'Cool Pack' }])),
  update: vi.fn<() => Promise<number>>(),
  getDir: vi.fn(() => Promise.resolve('C:\\instances\\a')),
}));

const revealInExplorer = vi.hoisted(() => vi.fn());

const showPackFilesLeft = vi.hoisted(() =>
  vi.fn<(params: ShowPackFilesLeftParams) => void>(),
);

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    instanceCommands: { ...original.instanceCommands, ...commands },
    applicationCommands: { ...original.applicationCommands, revealInExplorer },
  };
});

vi.mock('../../ui/showPackFiles', () => ({ showPackFilesLeft }));

import {
  useUpdateInstance,
  type UpdateInstanceParams,
} from '../updateInstance';

const queryTest = setupQueryTest();

const mountUpdate = () => {
  let run: ((params: UpdateInstanceParams) => Promise<unknown>) | undefined;

  const View = () => {
    run = useUpdateInstance().mutate;

    return null;
  };

  queryTest.mount(() => (
    <WithRunningInstances>
      <View />
      <GlobalDialogRenderer />
    </WithRunningInstances>
  ));

  return run!;
};

const update = () => mountUpdate()({ id: 'a' });

describe('useUpdateInstance', () => {
  beforeEach(() => {
    commands.update.mockReset();
    commands.list.mockClear();
    showPackFilesLeft.mockClear();
    revealInExplorer.mockReset().mockResolvedValue(null);
  });

  it('should_tell_of_the_files_when_the_update_left_a_choice', async () => {
    commands.update.mockResolvedValue(2);

    await update();

    await waitUntil(() => expect(showPackFilesLeft).toHaveBeenCalledOnce());
    expect(showPackFilesLeft.mock.calls[0]![0]).toMatchObject({
      instanceId: 'a',
      instanceName: 'Cool Pack',
      count: 2,
    });
  });

  it('should_stay_silent_when_the_update_left_no_choice', async () => {
    commands.update.mockResolvedValue(0);

    await update();

    expect(commands.list).not.toHaveBeenCalled();
    expect(showPackFilesLeft).not.toHaveBeenCalled();
  });

  describe('files to download by hand', () => {
    const PARAMS = { id: 'a', version: 'v2', optionalFiles: { Map: false } };

    const dialog = () => document.querySelector('[role="dialog"]');

    const stopAtFiles = async () => {
      commands.update.mockRejectedValueOnce({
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
      void mountUpdate()(PARAMS).catch(() => undefined);
      await waitUntil(() => expect(dialog()).not.toBeNull());
    };

    it('should_go_on_with_the_same_update_when_the_user_has_them', async () => {
      await stopAtFiles();
      commands.update.mockResolvedValue(0);

      expect(dialog()!.textContent).toContain('mods/map.jar');
      expect(dialog()!.querySelector('a')?.href).toBe(
        'https://example.com/map',
      );
      button(dialog()!, 'Continue')!.click();

      await waitUntil(() => expect(commands.update).toHaveBeenCalledTimes(2));
      expect(commands.update).toHaveBeenLastCalledWith('a', 'v2', {
        Map: false,
      });
      await waitUntil(() => expect(dialog()).toBeNull());
    });

    it('should_not_go_on_when_the_window_is_closed', async () => {
      await stopAtFiles();

      button(dialog()!, 'Close')!.click();
      await waitUntil(() => expect(dialog()).toBeNull());
      await letMutationsRun();

      expect(commands.update).toHaveBeenCalledOnce();
    });

    it('should_open_the_instance_folder_when_the_one_for_the_file_is_missing', async () => {
      await stopAtFiles();
      revealInExplorer.mockRejectedValueOnce(new Error('not a folder'));

      button(dialog()!, 'Open folder: Map')!.click();
      flush();

      await waitUntil(() =>
        expect(revealInExplorer.mock.calls).toEqual([
          ['C:\\instances\\a\\mods', true],
          ['C:\\instances\\a', true],
        ]),
      );
    });
  });
});
