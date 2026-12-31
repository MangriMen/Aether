import type { JSX } from '@solidjs/web';

import { render } from '@solidjs/web';
import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type * as Settings from '@/features/settings';
import type { ContentInstallParamsDto } from '@/platform/bindings/instance';
import type * as UiKit from '@/shared/ui-kit';

import { isTaskHeldByGame, type ProgressEvent } from '@/features/progress';
import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';
import { button } from '@/test/dom';
import { type RunningGameState } from '@/test/runningInstances';
import { waitUntil } from '@/test/waitUntil';
import { WithRunningInstances } from '@/test/WithRunningInstances';

const installContent = vi.hoisted(() => vi.fn());
const list = vi.hoisted(() => vi.fn());
const showToast = vi.hoisted(() => vi.fn());
const previewContentInstall = vi.hoisted(() => vi.fn());
// The retry reads the instance anew.
const get = vi.hoisted(() =>
  vi.fn(() => Promise.resolve({ gameVersion: '1.21.1', loader: 'fabric' })),
);

vi.mock('@/platform/ipc', () => ({
  instanceCommands: { installContent, list, previewContentInstall, get },
}));

vi.mock('@/features/settings', async (importOriginal) => ({
  ...(await importOriginal<typeof Settings>()),
  useSettingsSearchParams: () => ({ open: vi.fn() }),
}));

vi.mock('@/shared/ui-kit', async (importOriginal) => ({
  ...(await importOriginal<typeof UiKit>()),
  showToast,
}));

import { useInstallContent } from '../contentMutations';

let dispose: (() => void) | undefined;
let disposeToast: (() => void) | undefined;

const mountInstall = (running?: Record<string, RunningGameState>) => {
  let install!: ReturnType<typeof useInstallContent>;
  const container = document.createElement('div');
  document.body.append(container);
  dispose = render(
    () => (
      <QueryClientProvider client={new QueryClient()}>
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          <WithRunningInstances running={running}>
            {(() => {
              install = useInstallContent();
              return null;
            })()}
          </WithRunningInstances>
        </I18nProvider>
      </QueryClientProvider>
    ),
    container,
  );

  return install;
};

const providerId = { pluginId: 'aether', capabilityId: 'modrinth' };

const modpack: ContentInstallParamsDto = {
  type: 'modpack',
  data: { contentId: 'pack', contentVersion: 'v1', providerId },
};

const mod: ContentInstallParamsDto = {
  type: 'atomic',
  data: {
    instanceId: 'instance',
    gameVersion: '1.21.1',
    loader: 'fabric',
    contentId: 'sodium',
    contentType: 'mod',
    contentVersion: undefined,
    providerId,
  },
};

const toastShown = async () => {
  await waitUntil(() => expect(showToast).toHaveBeenCalled());
  return showToast.mock.calls[0]?.[0] as UiKit.ShowToastParams;
};

afterEach(() => {
  dispose?.();
  dispose = undefined;
  disposeToast?.();
  disposeToast = undefined;
  vi.clearAllMocks();
  document.body.replaceChildren();
});

describe('useInstallContent', () => {
  it('installs a modpack and reports success by its name', async () => {
    installContent.mockResolvedValue(undefined);

    await mountInstall().mutate({ payload: modpack, name: 'Cobblemon' });

    expect(installContent).toHaveBeenCalledWith(modpack);
    await expect(toastShown()).resolves.toMatchObject({
      title: 'Installed: Cobblemon',
      variant: 'success',
    });
  });

  it('names the instance the content was installed into', async () => {
    installContent.mockResolvedValue('mod');
    list.mockResolvedValue([{ id: 'instance', name: 'Survival' }]);

    await mountInstall().mutate({ payload: mod, name: 'Sodium' });

    await expect(toastShown()).resolves.toMatchObject({
      title: 'Installed: Sodium',
      description: 'Instance “Survival”.',
    });
  });

  it('names the content and the instance when the install fails', async () => {
    installContent.mockRejectedValue('boom');
    list.mockResolvedValue([{ id: 'instance', name: 'Survival' }]);

    await mountInstall()
      .mutate({ payload: mod, name: 'Sodium' })
      ?.catch(() => {});

    await expect(toastShown()).resolves.toMatchObject({
      title: 'Failed to install Sodium into instance “Survival”',
      variant: 'destructive',
    });
  });

  it('shows why a source refused a version named to it', async () => {
    installContent.mockRejectedValue({
      type: 'instance',
      payload: { code: 'CONTENT_FOR_GAME_VERSION_NOT_FOUND' },
    });
    list.mockResolvedValue([{ id: 'instance', name: 'Survival' }]);

    await mountInstall()
      .mutate({
        payload: { ...mod, data: { ...mod.data, contentVersion: 'v1' } },
        name: 'Sodium',
      })
      ?.catch(() => {});

    await expect(toastShown()).resolves.toMatchObject({
      description: 'No compatible content found for this game version',
    });
  });

  it('leaves the needed mods out only when asked to after a failure', async () => {
    installContent.mockRejectedValueOnce('boom').mockResolvedValue('mod');
    list.mockResolvedValue([{ id: 'instance', name: 'Survival' }]);
    previewContentInstall.mockResolvedValue({
      dependencies: [{ contentId: 'library', status: 'install' }],
    });

    await mountInstall()
      .mutate({ payload: mod, name: 'Sodium' })
      ?.catch(() => {});
    const { action } = await toastShown();

    // What the toast renders under the error.
    const toast = document.createElement('div');
    document.body.append(toast);
    disposeToast = render(
      () => (
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          {(action as () => JSX.Element)()}
        </I18nProvider>
      ),
      toast,
    );

    expect(installContent).toHaveBeenCalledExactlyOnceWith(mod);
    await waitUntil(() =>
      expect(button(toast, 'Install without the needed mods')).toBeDefined(),
    );
    button(toast, 'Install without the needed mods')!.click();

    await waitUntil(() => expect(installContent).toHaveBeenCalledTimes(2));
    expect(installContent.mock.lastCall?.[0]).toMatchObject({
      data: { contentId: 'sodium', skipDependencies: true },
    });
  });

  it.each([
    [true, 'The file is in use by the running game. Close it and try again'],
    [false, 'Instance storage error: the file is in use by another program'],
  ])(
    'blames the game for a busy file only while it runs (running: %s)',
    async (isRunning, description) => {
      installContent.mockRejectedValue({
        type: 'instance',
        payload: {
          code: 'STORAGE',
          payload: { cause: { type: 'io', kind: 'resource_busy' } },
        },
      });
      list.mockResolvedValue([{ id: 'instance', name: 'Survival' }]);
      previewContentInstall.mockResolvedValue({ dependencies: [] });

      // A content of its own: what is told of a task outlives the test.
      const contentId = `held-${isRunning}`;

      await mountInstall({ instance: { isLoading: false, isRunning } })
        .mutate({
          payload: { ...mod, data: { ...mod.data, contentId } },
          name: 'Sodium',
        })
        ?.catch(() => {});

      await expect(toastShown()).resolves.toMatchObject({ description });
      // The task of the install says the same.
      expect(
        isTaskHeldByGame({
          event: {
            type: 'pack_download',
            instancePath: 'instance',
            packId: contentId,
          },
          status: { type: 'failed' },
        } as ProgressEvent),
      ).toBe(isRunning);
    },
  );

  it('tells without an error that the content is already being installed', async () => {
    installContent.mockRejectedValue({
      type: 'instance',
      payload: { code: 'CONTENT_ALREADY_INSTALLING' },
    });

    await mountInstall()
      .mutate({ payload: mod, name: 'Sodium' })
      ?.catch(() => {});

    await expect(toastShown()).resolves.toEqual({
      title: 'This content is already being installed',
    });
  });

  it('tells to add a data pack to a world when one was installed for a mod', async () => {
    installContent.mockResolvedValue('datapack');
    list.mockResolvedValue([{ id: 'instance', name: 'Survival' }]);

    await mountInstall().mutate({ payload: mod, name: 'Terralith' });

    await expect(toastShown()).resolves.toMatchObject({
      title: 'Installed: Terralith',
      description:
        'Instance “Survival”. To use it, add the data pack to a world.',
      persistent: true,
    });
  });
});
