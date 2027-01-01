import { render } from '@solidjs/web';
import { QueryClientProvider } from '@tanstack/solid-query';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type * as Settings from '@/features/settings';
import type { ContentInstallParamsDto } from '@/platform/bindings/instance';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';
import { createQueryClient } from '@/shared/query';
import { Toaster } from '@/shared/ui-kit';
import { waitUntil } from '@/test/waitUntil';
import { WithRunningInstances } from '@/test/WithRunningInstances';

const installContent = vi.hoisted(() => vi.fn());

vi.mock('@/platform/ipc', () => ({
  instanceCommands: { installContent, list: () => Promise.resolve([]) },
}));

vi.mock('@/features/settings', async (importOriginal) => ({
  ...(await importOriginal<typeof Settings>()),
  useSettingsSearchParams: () => ({ open: vi.fn() }),
}));

import { useInstallContent } from '../contentMutations';

// A modpack needs no instance to be named: its failure is told in the callback of the mutation.
const modpack = (contentId: string): ContentInstallParamsDto => ({
  type: 'modpack',
  data: {
    contentId,
    contentVersion: 'v1',
    providerId: { pluginId: 'aether', capabilityId: 'modrinth' },
  },
});

const dataPack = (contentId: string): ContentInstallParamsDto => ({
  type: 'atomic',
  data: {
    instanceId: 'instance',
    gameVersion: '1.21.1',
    contentId,
    contentType: 'datapack',
    providerId: { pluginId: 'aether', capabilityId: 'modrinth' },
  },
});

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  vi.clearAllMocks();
  document.body.replaceChildren();
});

const mountInstall = () => {
  let install!: ReturnType<typeof useInstallContent>;

  const Install = () => {
    install = useInstallContent();
    return null;
  };

  const container = document.createElement('div');
  document.body.append(container);
  dispose = render(
    () => (
      <QueryClientProvider client={createQueryClient()}>
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          <Toaster />
          <WithRunningInstances>
            <Install />
          </WithRunningInstances>
        </I18nProvider>
      </QueryClientProvider>
    ),
    container,
  );

  return install;
};

/** Starts two installs, each from a task of its own as two clicks are; the second never ends. */
const installTwo = async (payloadOf = modpack) => {
  let end!: {
    resolve: (installedAs?: string) => void;
    reject: (error: unknown) => void;
  };
  installContent
    .mockReturnValueOnce(
      new Promise((resolve, reject) => (end = { resolve, reject })),
    )
    .mockReturnValueOnce(new Promise(() => {}));
  const install = mountInstall();
  const nextTask = () => new Promise((resolve) => setTimeout(resolve));

  for (const name of ['Cobblemon', 'Prominence']) {
    void install.mutate({ payload: payloadOf(name), name })?.catch(() => {});
    await nextTask();
  }

  return end;
};

describe('a queue of installs', () => {
  it('should tell of a failed install when another one is still running', async () => {
    const first = await installTwo();

    first.reject('boom');

    await waitUntil(() =>
      expect(document.body.textContent).toContain(
        'Failed to install Cobblemon',
      ),
    );
  });

  it('should tell of a finished data pack install when another one is still running', async () => {
    const first = await installTwo(dataPack);

    first.resolve('datapack');

    await waitUntil(() =>
      expect(document.body.textContent).toContain('Installed: Cobblemon'),
    );
  });
});
