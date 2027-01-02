import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { createRoot, createSignal, flush, Show } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';
import type * as UiKit from '@/shared/ui-kit';

import {
  dismissDialogsWithoutUrl,
  GlobalDialogRenderer,
} from '@/shared/dialogs';
import { showToast } from '@/shared/ui-kit';
import { deferred } from '@/test/deferred';
import { renderWithLanguage } from '@/test/renderWithLanguage';
import { letMutationsRun, waitUntil } from '@/test/waitUntil';
import { WithRunningInstances } from '@/test/WithRunningInstances';

const commands = vi.hoisted(() => ({
  import: vi.fn(),
  listOptionalFilesOfSource: vi.fn(),
  update: vi.fn(),
  grantHostAccess: vi.fn(),
  grantLocalHostAccess: vi.fn(),
  grantFolderAccess: vi.fn(),
}));

const picker = vi.hoisted(() => ({ open: vi.fn() }));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    instanceCommands: {
      ...original.instanceCommands,
      list: () => Promise.resolve([{ id: 'a', name: 'Cool Pack' }]),
      import: commands.import,
      listOptionalFilesOfSource: commands.listOptionalFilesOfSource,
      update: commands.update,
    },
    pluginsCommands: commands,
    importersCommands: {},
  };
});
vi.mock('@tauri-apps/plugin-dialog', () => ({ open: picker.open }));
vi.mock('@/shared/ui-kit', async (importOriginal) => ({
  ...(await importOriginal<typeof UiKit>()),
  showToast: vi.fn(),
}));

import { ImportInstanceForm } from '../ImportInstanceForm';

const FILE = 'C:\\packs\\sky\\pack.toml';
const IMPORTER = {
  id: 'toml',
  name: 'Packwiz',
  fieldLabel: 'Pack file',
  pickFolder: false,
};

const onSubmit = vi.fn();
const [isFormOpen, setIsFormOpen] = createRoot(() => createSignal(true));
let host: HTMLElement;

const mount = (importer: Partial<typeof IMPORTER> = {}) => {
  ({ host } = renderWithLanguage(() => (
    <QueryClientProvider client={new QueryClient()}>
      <WithRunningInstances>
        <Show when={isFormOpen()}>
          <ImportInstanceForm
            pluginId='packwiz'
            importer={{ ...IMPORTER, ...importer } as never}
            footerButtons={(isSubmitting) => (
              <button type='submit' disabled={isSubmitting()}>
                Import
              </button>
            )}
            onSubmit={onSubmit}
          />
        </Show>
        <GlobalDialogRenderer />
      </WithRunningInstances>
    </QueryClientProvider>
  )));
};

const input = () => host.querySelector('input')!;

const type = (value: string) => {
  input().value = value;
  input().dispatchEvent(new InputEvent('input', { bubbles: true }));
  flush();
};

const submit = () => {
  host.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
  flush();
};

const browse = () =>
  host.querySelector<HTMLButtonElement>('[aria-label="Browse"]')!.click();

const dialogs = () => [...document.querySelectorAll('[role="dialog"]')];

const answer = async (name: string) => {
  await waitUntil(() => expect(dialogs()).toHaveLength(1));
  [...dialogs()[0]!.querySelectorAll('button')]
    .find((button) => button.textContent === name)!
    .click();
  flush();
};

/** The folder is not yet the plugin's: a dry run says so, a grant gives it. */
const needFolder = () =>
  commands.grantFolderAccess.mockImplementation(
    (_id: string, _path: string, dryRun: boolean) =>
      Promise.resolve({
        type: dryRun ? 'needed' : 'granted',
        folder: 'C:\\packs\\sky',
      }),
  );

const imported = {
  pluginId: 'packwiz',
  importerId: 'toml',
  path: FILE,
  optionalFiles: null,
};

beforeEach(() => {
  commands.import.mockReset().mockResolvedValue(undefined);
  commands.update.mockReset().mockResolvedValue(0);
  commands.listOptionalFilesOfSource
    .mockReset()
    .mockResolvedValue({ game: null, files: [] });
  setIsFormOpen(true);
  commands.grantFolderAccess.mockReset();
  commands.grantHostAccess.mockReset();
  commands.grantLocalHostAccess.mockReset();
  picker.open.mockReset();
  onSubmit.mockReset();
  vi.mocked(showToast).mockClear();
  dismissDialogsWithoutUrl();
});

describe('ImportInstanceForm', () => {
  it('should_send_nothing_for_an_empty_path', async () => {
    mount();

    submit();

    await waitUntil(() => expect(host.textContent).toContain('Enter a path'));
    await letMutationsRun();
    expect(commands.grantFolderAccess).not.toHaveBeenCalled();
    expect(commands.import).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('should_grant_the_folder_and_only_then_import', async () => {
    needFolder();
    mount();
    type(FILE);

    submit();
    await waitUntil(() => expect(dialogs()).toHaveLength(1));
    expect(commands.import).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
    await answer('Allow');

    await waitUntil(() =>
      expect(commands.import.mock.calls[0]?.[0]).toEqual(imported),
    );
    expect(commands.import).toHaveBeenCalledOnce();
    expect(commands.grantFolderAccess).toHaveBeenLastCalledWith(
      'packwiz',
      FILE,
      false,
    );
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it('should_neither_grant_nor_import_when_the_user_refuses', async () => {
    needFolder();
    mount();
    type(FILE);

    submit();
    await answer("Don't allow");
    await waitUntil(() => expect(dialogs()).toHaveLength(0));
    await letMutationsRun();

    expect(commands.grantFolderAccess.mock.calls).toEqual([
      ['packwiz', FILE, true],
    ]);
    expect(commands.import).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('should_tell_the_footer_that_it_submits_until_the_import_is_over', async () => {
    const running = deferred<void>();
    commands.import.mockReturnValue(running.promise);
    mount();
    type('sky-pack');
    const button = () =>
      host.querySelector<HTMLButtonElement>('button[type=submit]')!;

    submit();
    await waitUntil(() => expect(commands.import).toHaveBeenCalledOnce());

    expect(button().disabled).toBe(true);
    running.resolve();
    await waitUntil(() => expect(button().disabled).toBe(false));
  });

  it.each([
    ['file', false],
    ['folder', true],
  ])(
    'should_ask_about_what_was_picked_as_a_%s_right_away',
    async (_kind, pickFolder) => {
      needFolder();
      picker.open.mockResolvedValue(FILE);
      mount({ pickFolder });

      browse();

      await waitUntil(() => expect(dialogs()).toHaveLength(1));
      expect(picker.open).toHaveBeenCalledWith({
        multiple: false,
        directory: pickFolder,
      });
      expect(input().value).toBe(FILE);
      expect(commands.grantFolderAccess.mock.calls).toEqual([
        ['packwiz', FILE, true],
      ]);
      await answer('Allow');
      await waitUntil(() =>
        expect(commands.grantFolderAccess).toHaveBeenLastCalledWith(
          'packwiz',
          FILE,
          false,
        ),
      );
      expect(commands.import).not.toHaveBeenCalled();
    },
  );

  it('should_ask_once_when_the_form_is_sent_while_the_pick_is_being_asked', async () => {
    needFolder();
    picker.open.mockResolvedValue(FILE);
    mount();
    browse();
    await waitUntil(() => expect(dialogs()).toHaveLength(1));

    submit();
    await letMutationsRun();
    flush();
    await answer('Allow');

    await waitUntil(() => expect(commands.import).toHaveBeenCalledOnce());
    expect(commands.grantFolderAccess).toHaveBeenCalledTimes(2);
  });

  it('should_ask_nothing_when_the_picker_is_closed', async () => {
    picker.open.mockResolvedValue(null);
    mount();
    type('sky-pack');

    browse();
    await waitUntil(() => expect(picker.open).toHaveBeenCalled());
    await letMutationsRun();

    expect(input().value).toBe('sky-pack');
    expect(commands.grantFolderAccess).not.toHaveBeenCalled();
  });

  describe('optional files', () => {
    const LISTED = {
      game: null,
      files: [
        { id: 'map', name: 'Map', defaultEnabled: true, isNew: true },
        { id: 'rain', name: 'Rain', defaultEnabled: false, isNew: true },
      ],
    };

    it('should_import_with_the_choice_of_the_user', async () => {
      commands.listOptionalFilesOfSource.mockResolvedValue(LISTED);
      mount();
      type('sky-pack');

      submit();
      await waitUntil(() => expect(dialogs()).toHaveLength(1));
      expect(commands.listOptionalFilesOfSource).toHaveBeenCalledWith(
        'packwiz',
        'toml',
        'sky-pack',
      );
      expect(onSubmit).not.toHaveBeenCalled();
      dialogs()[0]!
        .querySelector<HTMLInputElement>('input[type="checkbox"]')!
        .click();
      flush();
      await answer('Import');

      await waitUntil(() =>
        expect(commands.import.mock.calls[0]?.[0]).toMatchObject({
          optionalFiles: { map: false, rain: false },
        }),
      );
      expect(onSubmit).toHaveBeenCalledOnce();
    });

    it('should_not_import_when_the_choice_is_called_off', async () => {
      commands.listOptionalFilesOfSource.mockResolvedValue(LISTED);
      mount();
      type('sky-pack');

      submit();
      await answer('Cancel');
      await waitUntil(() => expect(dialogs()).toHaveLength(0));
      await letMutationsRun();

      expect(commands.import).not.toHaveBeenCalled();
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('should_not_import_when_the_files_cannot_be_listed', async () => {
      commands.listOptionalFilesOfSource.mockRejectedValue(new Error('failed'));
      mount();
      type('sky-pack');

      submit();
      await waitUntil(() => expect(showToast).toHaveBeenCalled());
      await letMutationsRun();

      expect(commands.import).not.toHaveBeenCalled();
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('should_neither_ask_nor_import_when_the_form_is_closed_meanwhile', async () => {
      const list = deferred<typeof LISTED>();
      commands.listOptionalFilesOfSource.mockReturnValue(list.promise);
      mount();
      type('sky-pack');

      submit();
      await waitUntil(() =>
        expect(commands.listOptionalFilesOfSource).toHaveBeenCalledOnce(),
      );
      setIsFormOpen(false);
      flush();
      list.resolve(LISTED);
      await letMutationsRun();
      flush();

      expect(dialogs()).toHaveLength(0);
      expect(commands.import).not.toHaveBeenCalled();
    });
  });

  it('should_go_on_with_the_created_instance_when_files_were_downloaded_by_hand', async () => {
    commands.listOptionalFilesOfSource.mockResolvedValue({
      game: null,
      files: [{ id: 'map', name: 'Map', defaultEnabled: true, isNew: true }],
    });
    commands.import.mockRejectedValue({
      type: 'plugin',
      payload: {
        code: 'MANUAL_DOWNLOADS_NEEDED',
        payload: {
          pluginId: 'packwiz',
          instanceId: 'a',
          downloads: [
            {
              name: 'Rain',
              url: 'https://example.com/rain',
              path: 'mods/rain.jar',
            },
          ],
          cause: { type: 'unknown', details: 'get them' },
        },
      },
    });
    mount();
    type('sky-pack');

    submit();
    await answer('Import');
    await waitUntil(() =>
      expect(dialogs()[0]?.textContent).toContain('mods/rain.jar'),
    );
    await answer('Continue');

    await waitUntil(() =>
      expect(commands.update).toHaveBeenCalledExactlyOnceWith('a', null, {
        map: true,
      }),
    );
    expect(commands.import).toHaveBeenCalledOnce();
  });
});
