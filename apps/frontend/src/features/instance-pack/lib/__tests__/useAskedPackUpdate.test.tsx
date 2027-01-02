import { createStore, flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { RunningInstancesContext } from '@/features/instance';
import {
  dismissDialogsWithoutUrl,
  GlobalDialogRenderer,
} from '@/shared/dialogs';
import { Toaster } from '@/shared/ui-kit';
import { deferred } from '@/test/deferred';
import { button } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';
import {
  runningInstancesValue,
  type RunningGameState,
} from '@/test/runningInstances';
import { letMutationsRun, waitUntil } from '@/test/waitUntil';

import type { OptionalFile } from '../../model/optionalFiles';

const commands = vi.hoisted(() => ({
  list: vi.fn(() => Promise.resolve([{ id: 'a', name: 'Cool Pack' }])),
  get: vi.fn(() =>
    Promise.resolve({
      id: 'a',
      name: 'Cool Pack',
      gameVersion: '1.21',
      loader: 'fabric',
    }),
  ),
  listOptionalFilesOfInstance: vi.fn(),
  update: vi.fn(() => Promise.resolve(0)),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    instanceCommands: { ...original.instanceCommands, ...commands },
  };
});

import { useAskedPackUpdate } from '../useAskedPackUpdate';

const file = (id: string, more: Partial<OptionalFile> = {}): OptionalFile => ({
  id,
  name: id,
  description: null,
  defaultEnabled: true,
  selected: null,
  isNew: false,
  ...more,
});

const SHADERS = file('Shaders', { defaultEnabled: false, isNew: true });
const MAP = file('Map', { selected: false, description: 'Shows the world' });

const queryTest = setupQueryTest();

const dialog = () =>
  document.querySelector('[role="dialog"], [role="alertdialog"]');

const answer = async (name: string) => {
  await waitUntil(() => expect(dialog()).not.toBeNull());
  button(dialog()!, name)!.click();
  flush();
};

const checkboxes = () => [
  ...dialog()!.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'),
];

const listed = (files: OptionalFile[], gameVersion?: string) =>
  commands.listOptionalFilesOfInstance.mockResolvedValue({
    game: gameVersion ? { gameVersion, modLoader: 'fabric' } : null,
    files,
  });

const mount = () => {
  const [running, setRunning] = createStore<{
    instances: Record<string, RunningGameState>;
  }>({ instances: {} });
  let asked: ReturnType<typeof useAskedPackUpdate> | undefined;

  const View = () => {
    asked = useAskedPackUpdate();

    return null;
  };

  queryTest.mount(() => (
    <RunningInstancesContext value={runningInstancesValue(running)}>
      <View />
      <Toaster />
      <GlobalDialogRenderer />
    </RunningInstancesContext>
  ));

  return {
    asked: asked!,
    startGame: () => {
      setRunning((state) => {
        state.instances['a'] = { isLoading: false, isRunning: true };
      });
      flush();
    },
  };
};

describe('useAskedPackUpdate', () => {
  beforeEach(() => {
    commands.update.mockClear();
    commands.listOptionalFilesOfInstance.mockReset();
    dismissDialogsWithoutUrl();
    flush();
  });

  it('should_ask_once_and_send_the_whole_choice_when_the_pack_has_new_files', async () => {
    listed([MAP, SHADERS], '1.21.4');
    const { asked } = mount();

    void asked.updatePack('a');
    await waitUntil(() => expect(dialog()).not.toBeNull());

    expect(dialog()!.textContent).toContain('Update the modpack of Cool Pack?');
    expect(dialog()!.textContent).toContain('Minecraft 1.21.4 (Fabric)');
    expect(dialog()!.textContent).toContain('Shaders · new');
    expect(dialog()!.textContent).not.toContain('Map · new');
    // The new one first: as the pack has it. The other as it was chosen before.
    expect(checkboxes().map(({ checked }) => checked)).toEqual([false, false]);
    checkboxes()[0]!.click();
    flush();
    await answer('Update');

    await waitUntil(() =>
      expect(commands.update).toHaveBeenCalledExactlyOnceWith('a', null, {
        Shaders: true,
        Map: false,
      }),
    );
  });

  it('should_ask_only_about_the_update_when_no_file_is_new', async () => {
    listed([MAP], '1.21');
    const { asked } = mount();

    void asked.updatePack('a');
    await waitUntil(() => expect(dialog()).not.toBeNull());

    expect(checkboxes()).toHaveLength(0);
    expect(dialog()!.textContent).not.toContain('Minecraft');
    await answer('Update');

    await waitUntil(() =>
      expect(commands.update).toHaveBeenCalledExactlyOnceWith('a', null, null),
    );
  });

  it('should_not_update_when_the_choice_is_called_off', async () => {
    listed([SHADERS]);
    const { asked } = mount();

    const run = asked.updatePack('a');
    await answer('Cancel');
    await run;
    await letMutationsRun();

    expect(commands.update).not.toHaveBeenCalled();
  });

  it('should_ask_nothing_when_the_game_starts_while_the_files_are_listed', async () => {
    const list = deferred<unknown>();
    commands.listOptionalFilesOfInstance.mockReturnValue(list.promise);
    const { asked, startGame } = mount();

    const run = asked.updatePack('a');
    await waitUntil(() => expect(asked.listingFor('a')).toBe('update'));
    startGame();
    list.resolve({ game: null, files: [SHADERS] });
    await run;
    flush();

    expect(dialog()).toBeNull();
    expect(commands.update).not.toHaveBeenCalled();
  });

  it('should_ask_once_when_it_is_started_again_while_the_files_are_listed', async () => {
    const list = deferred<unknown>();
    commands.listOptionalFilesOfInstance.mockReturnValue(list.promise);
    const { asked } = mount();

    const run = asked.updatePack('a');
    await waitUntil(() => expect(asked.listingFor('a')).toBe('update'));
    expect(asked.listingFor('b')).toBeUndefined();
    await asked.chooseOptionalFiles('a');

    expect(commands.listOptionalFilesOfInstance).toHaveBeenCalledOnce();
    list.resolve({ game: null, files: [MAP] });
    await answer('Cancel');
    await run;
  });

  it('should_not_update_when_the_files_cannot_be_listed', async () => {
    commands.listOptionalFilesOfInstance.mockRejectedValue(
      new Error('offline'),
    );
    const { asked } = mount();

    await asked.updatePack('a');

    await waitUntil(() =>
      expect(document.body.textContent).toContain(
        'Failed to update instance Cool Pack',
      ),
    );
    expect(dialog()).toBeNull();
    expect(commands.update).not.toHaveBeenCalled();
  });

  it('should_offer_the_choice_again_when_no_file_is_new', async () => {
    listed([MAP]);
    const { asked } = mount();

    void asked.chooseOptionalFiles('a');
    await waitUntil(() => expect(checkboxes()).toHaveLength(1));
    checkboxes()[0]!.click();
    flush();
    await answer('Update');

    await waitUntil(() =>
      expect(commands.update).toHaveBeenCalledExactlyOnceWith('a', null, {
        Map: true,
      }),
    );
  });

  it('should_tell_that_there_is_nothing_to_choose', async () => {
    listed([]);
    const { asked } = mount();

    await asked.chooseOptionalFiles('a');

    await waitUntil(() =>
      expect(document.body.textContent).toContain(
        'The modpack has no optional mods',
      ),
    );
    expect(dialog()).toBeNull();
  });

  it('should_resume_without_a_question_when_everything_is_chosen', async () => {
    listed([MAP]);
    const { asked } = mount();

    await asked.resumePack('a');

    await waitUntil(() =>
      expect(commands.update).toHaveBeenCalledExactlyOnceWith('a', null, null),
    );
    expect(dialog()).toBeNull();
  });
});
