import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as UiKit from '@/shared/ui-kit';

import {
  dismissDialogsWithoutUrl,
  GlobalDialogRenderer,
} from '@/shared/dialogs';
import { deferred } from '@/test/deferred';
import { renderWithLanguage } from '@/test/renderWithLanguage';
import { letMutationsRun, waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  import: vi.fn(),
  grantHostAccess: vi.fn(),
  grantLocalHostAccess: vi.fn(),
  grantFolderAccess: vi.fn(),
}));

const picker = vi.hoisted(() => ({ open: vi.fn() }));

vi.mock('@/platform/ipc', () => ({
  instanceCommands: { import: commands.import },
  pluginsCommands: commands,
  importersCommands: {},
}));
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
let host: HTMLElement;

const mount = (importer: Partial<typeof IMPORTER> = {}) => {
  ({ host } = renderWithLanguage(() => (
    <QueryClientProvider client={new QueryClient()}>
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
      <GlobalDialogRenderer />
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

const answer = async (name: 'Allow' | "Don't allow") => {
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

const imported = { pluginId: 'packwiz', importerId: 'toml', path: FILE };

beforeEach(() => {
  commands.import.mockReset().mockResolvedValue(undefined);
  commands.grantFolderAccess.mockReset();
  commands.grantHostAccess.mockReset();
  commands.grantLocalHostAccess.mockReset();
  picker.open.mockReset();
  onSubmit.mockReset();
  dismissDialogsWithoutUrl();

  // jsdom has none, and the tooltip of the browse button asks for it.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );

  return () => vi.unstubAllGlobals();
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
});
