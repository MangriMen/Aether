import { beforeEach, describe, expect, it, vi } from 'vitest';

import { deferred } from '@/test/deferred';
import { setupQueryTest } from '@/test/queryTest';

const commands = vi.hoisted(() => ({
  previewPluginImport: vi.fn(),
  import: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  pluginsCommands: commands,
}));

import { PluginImportDialog } from '../PluginImportDialog';

const ARCHIVE = 'C:\\plugins\\plugin.zip';

const previewOf = (sha: string) => ({
  manifest: {
    id: 'p',
    name: 'Plugin',
    version: '2.0.0',
    description: null,
    authors: [],
    license: null,
    apiVersion: null,
    allowedHosts: [],
    wideAllowedHosts: [],
    hostFunctions: null,
    hostFunctionRisks: [],
  },
  capabilities: null,
  archiveSha256: sha,
  hasLeftoverCache: false,
  replaces: {
    token: `token-of-${sha}`,
    installed: null,
    source: null,
    settings: null,
    hasUnagreedAccess: false,
    enabled: false,
  },
});

const installButton = () =>
  [...document.querySelectorAll('button')].find(
    (b) => b.textContent?.trim() === 'Install',
  )!;

const queryTest = setupQueryTest();

beforeEach(() => {
  // Not `vi.resetAllMocks()`: it would reset the console spies of `setupQueryTest` too.
  Object.values(commands).forEach((command) => command.mockReset());
  commands.previewPluginImport.mockResolvedValue(previewOf('first'));
  commands.import.mockResolvedValue('installed');
});

const mount = async (onClose = vi.fn()) => {
  queryTest.mount(() => (
    <PluginImportDialog path={ARCHIVE} onClose={onClose} />
  ));
  await vi.waitFor(() => {
    expect(installButton().disabled).toBe(false);
  });

  return onClose;
};

describe('PluginImportDialog', () => {
  it('should_import_once_with_what_was_shown_when_confirmed_twice_at_once', async () => {
    const result = deferred<string>();
    commands.import.mockReturnValue(result.promise);
    const onClose = await mount();

    installButton().click();
    installButton().click();
    result.resolve('installed');

    await vi.waitFor(() => {
      expect(onClose).toHaveBeenCalled();
    });
    expect(commands.import).toHaveBeenCalledTimes(1);
    expect(commands.import).toHaveBeenCalledWith(
      ARCHIVE,
      'first',
      'token-of-first',
    );
  });

  it('should_focus_cancel_when_the_dialog_opens', async () => {
    await mount();

    await vi.waitFor(() => {
      expect(document.activeElement?.textContent).toBe('Cancel');
    });
  });

  it('should_say_that_a_kept_folder_is_writable_when_the_plugin_may_write_to_it', async () => {
    const preview = previewOf('first');
    commands.previewPluginImport.mockResolvedValue({
      ...preview,
      replaces: {
        ...preview.replaces,
        settings: {
          allowedHosts: [],
          localHosts: [],
          allowedPaths: [
            { hostPath: 'D:\\packs', pluginPath: '/p', readOnly: false },
          ],
        },
      },
    });

    await mount();

    expect(document.body.textContent).toContain('D:\\packs (Read and write)');
  });

  it('should_show_the_new_preview_before_another_try_when_the_shown_one_is_stale', async () => {
    commands.import.mockRejectedValueOnce({
      type: 'plugin',
      payload: {
        code: 'REPLACED_PLUGIN_CHANGED',
        payload: { pluginId: 'p' },
      },
    });
    const onClose = await mount();
    commands.previewPluginImport.mockResolvedValue(previewOf('second'));

    installButton().click();

    await vi.waitFor(() => {
      expect(document.body.textContent).toContain('changed after it was shown');
      expect(installButton().disabled).toBe(false);
    });
    expect(onClose).not.toHaveBeenCalled();

    installButton().click();

    await vi.waitFor(() => {
      expect(commands.import).toHaveBeenLastCalledWith(
        ARCHIVE,
        'second',
        'token-of-second',
      );
    });
  });
});
