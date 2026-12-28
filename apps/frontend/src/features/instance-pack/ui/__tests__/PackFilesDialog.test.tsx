import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { RunningInstancesContext } from '@/features/instance';
import { GlobalDialogRenderer, useGlobalDialog } from '@/shared/dialogs';
import { setupQueryTest } from '@/test/queryTest';
import {
  runningInstancesValue,
  type RunningGameState,
} from '@/test/runningInstances';
import { letMutationsRun, waitUntil } from '@/test/waitUntil';

import type { PackCopy, PackFile } from '../../model/packFiles';

const commands = vi.hoisted(() => ({
  listPackFiles: vi.fn<(id: string) => Promise<PackFile[]>>(),
  choosePackFiles: vi.fn<(id: string, copies: PackCopy[]) => Promise<null>>(),
  removePackFile: vi.fn<(id: string, path: string) => Promise<null>>(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    instanceCommands: { ...original.instanceCommands, ...commands },
  };
});

import { PackFilesDialog } from '../PackFilesDialog';

const mine = (inPlace: boolean, isOlder = false) =>
  ({
    side: 'mine',
    inPlace,
    isOlder,
    dropsCopy: false,
    location: 'mine',
  }) as const;
const pack = (inPlace: boolean, dropsCopy = false) =>
  ({
    side: 'pack',
    inPlace,
    isOlder: false,
    dropsCopy,
    location: 'pack',
  }) as const;

const OPTIONS: PackFile = {
  path: 'options.txt',
  versions: [mine(true), pack(false)],
  removal: null,
};
const OPTIONS_OF_PACK: PackFile = {
  path: 'options.txt',
  versions: [pack(true), mine(false)],
  removal: null,
};
const CONFIG: PackFile = {
  path: 'config/a.toml',
  versions: [mine(true), pack(false)],
  removal: null,
};
const EDITED_AGAIN: PackFile = {
  path: 'config/b.toml',
  versions: [mine(true), mine(false, true), pack(false, true)],
  removal: null,
};
const DROPPED: PackFile = {
  path: 'kubejs/a.js',
  versions: [mine(true)],
  removal: { dropsCopy: false },
};
const DELETED: PackFile = {
  path: 'kubejs/a.js',
  versions: [mine(false)],
  removal: null,
};

const queryTest = setupQueryTest();

const button = (label: string, index = 0) =>
  [...document.querySelectorAll('button')].filter(
    (element) => element.textContent?.trim() === label,
  )[index]!;

const mount = async (files: PackFile[], running?: RunningGameState) => {
  commands.listPackFiles.mockResolvedValue(files);
  queryTest.mount(() => (
    <RunningInstancesContext
      value={runningInstancesValue({ instances: { a: running } })}
    >
      <PackFilesDialog open instanceId='a' />
      <GlobalDialogRenderer />
    </RunningInstancesContext>
  ));
  await waitUntil(() =>
    expect(document.body.textContent).toContain(files[0]!.path),
  );
};

const click = (element: HTMLElement) => {
  element.click();
  flush();
};

describe('PackFilesDialog', () => {
  // The dialogs live in a module store: a failed test must not leave one open.
  afterEach(() => {
    const [, setStore] = useGlobalDialog();
    setStore((store) => {
      store.dialogs = {};
    });
    flush();
  });

  beforeEach(() => {
    commands.listPackFiles.mockReset();
    commands.choosePackFiles.mockReset().mockResolvedValue(null);
    commands.removePackFile.mockReset().mockResolvedValue(null);
  });

  it('should_delete_a_file_the_pack_no_longer_has_and_keep_the_focus_in_its_row', async () => {
    await mount([DROPPED]);
    expect(button('Mine')).toBeUndefined();

    commands.listPackFiles.mockResolvedValue([DELETED]);
    const remove = button('Delete');
    remove.focus();
    click(remove);

    await waitUntil(() => expect(button('Mine')).toBeDefined());
    expect(button('Delete')).toBeUndefined();
    expect(document.activeElement?.getAttribute('aria-label')).toContain(
      DROPPED.path,
    );
    expect(commands.removePackFile).toHaveBeenCalledExactlyOnceWith(
      'a',
      DROPPED.path,
    );
  });

  it('should_ask_first_when_deleting_a_file_loses_a_kept_version', async () => {
    await mount([{ ...DROPPED, removal: { dropsCopy: true } }]);

    click(button('Delete'));
    await waitUntil(() => expect(button('Cancel')).toBeDefined());
    expect(commands.removePackFile).not.toHaveBeenCalled();
    // The one in the question, after the one in the row.
    click(button('Delete', 1));

    await waitUntil(() =>
      expect(commands.removePackFile).toHaveBeenCalledOnce(),
    );
  });

  it('should_delete_nothing_when_losing_a_kept_version_is_refused', async () => {
    await mount([{ ...DROPPED, removal: { dropsCopy: true } }]);

    click(button('Delete'));
    await waitUntil(() => expect(button('Cancel')).toBeDefined());
    click(button('Cancel'));
    await waitUntil(() => expect(button('Cancel')).toBeUndefined());
    await letMutationsRun();

    expect(commands.removePackFile).not.toHaveBeenCalled();
  });

  it('should_delete_nothing_while_the_game_runs', async () => {
    await mount([DROPPED], { isLoading: false, isRunning: true });

    expect(button('Delete').disabled).toBe(true);
  });

  it('should_put_in_the_version_chosen_for_one_file', async () => {
    await mount([OPTIONS, CONFIG]);
    expect(button('Mine').ariaPressed).toBe('true');

    commands.listPackFiles.mockResolvedValue([OPTIONS_OF_PACK, CONFIG]);
    const chosen = button("The pack's");
    click(chosen);

    await waitUntil(() => expect(chosen.ariaPressed).toBe('true'));
    expect(button('Mine').ariaPressed).toBe('false');
    expect(button('Mine', 1).ariaPressed).toBe('true');
    expect(commands.choosePackFiles).toHaveBeenCalledExactlyOnceWith('a', [
      { side: 'pack', path: 'options.txt' },
    ]);
  });

  it('should_choose_nothing_when_the_version_in_place_is_clicked', async () => {
    await mount([OPTIONS]);

    click(button('Mine'));
    await letMutationsRun();

    expect(button('Mine').ariaPressed).toBe('true');
    expect(commands.choosePackFiles).not.toHaveBeenCalled();
  });

  it('should_keep_the_focus_and_take_no_other_choice_while_one_is_under_way', async () => {
    commands.choosePackFiles.mockReturnValue(new Promise(() => {}));
    await mount([OPTIONS, CONFIG]);

    const chosen = button("The pack's");
    chosen.focus();
    click(chosen);
    await waitUntil(() =>
      expect(commands.choosePackFiles).toHaveBeenCalledOnce(),
    );
    click(button("The pack's", 1));
    await letMutationsRun();

    expect(chosen.disabled).toBe(false);
    expect(document.activeElement).toBe(chosen);
    expect(commands.choosePackFiles).toHaveBeenCalledOnce();
  });

  it('should_put_in_a_version_of_every_file_when_all_are_chosen', async () => {
    await mount([OPTIONS, CONFIG]);

    click(button('Take all from the pack'));

    await waitUntil(() =>
      expect(commands.choosePackFiles).toHaveBeenCalledExactlyOnceWith('a', [
        { side: 'pack', path: 'options.txt' },
        { side: 'pack', path: 'config/a.toml' },
      ]),
    );
  });

  it('should_keep_the_focus_and_take_nothing_more_when_all_are_of_the_side', async () => {
    await mount([OPTIONS]);
    commands.listPackFiles.mockResolvedValue([OPTIONS_OF_PACK]);
    const takeAll = button('Take all from the pack');
    expect(takeAll.ariaDisabled).toBeNull();

    takeAll.focus();
    click(takeAll);
    await waitUntil(() => expect(takeAll.ariaDisabled).toBe('true'));
    click(takeAll);
    await letMutationsRun();

    expect(document.activeElement).toBe(takeAll);
    expect(takeAll.disabled).toBe(false);
    expect(commands.choosePackFiles).toHaveBeenCalledOnce();
  });

  it('should_ask_first_when_a_kept_version_would_be_lost', async () => {
    await mount([EDITED_AGAIN]);

    click(button("The pack's"));
    await waitUntil(() => expect(button('Cancel')).toBeDefined());
    expect(commands.choosePackFiles).not.toHaveBeenCalled();
    click(button('Choose'));

    await waitUntil(() =>
      expect(commands.choosePackFiles).toHaveBeenCalledExactlyOnceWith('a', [
        { side: 'pack', path: 'config/b.toml' },
      ]),
    );
  });

  it('should_choose_nothing_when_losing_a_kept_version_is_refused', async () => {
    await mount([EDITED_AGAIN]);

    click(button("The pack's"));
    await waitUntil(() => expect(button('Cancel')).toBeDefined());
    click(button('Cancel'));
    await waitUntil(() => expect(button('Cancel')).toBeUndefined());
    await letMutationsRun();

    expect(commands.choosePackFiles).not.toHaveBeenCalled();
  });

  it('should_allow_no_choice_while_the_game_runs', async () => {
    await mount([OPTIONS], { isLoading: false, isRunning: true });

    expect(button("The pack's").disabled).toBe(true);
    expect(button('Take all from the pack').disabled).toBe(true);
  });
});
