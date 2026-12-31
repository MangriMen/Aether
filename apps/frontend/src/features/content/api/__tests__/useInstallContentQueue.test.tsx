import { render } from '@solidjs/web';
import { QueryClientProvider } from '@tanstack/solid-query';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type * as Settings from '@/features/settings';
import type { ContentInstallParamsDto } from '@/platform/bindings/instance';

import { RunningInstancesContext } from '@/features/instance';
import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';
import { createQueryClient } from '@/shared/query';
import { Toaster } from '@/shared/ui-kit';
import { runningInstancesValue } from '@/test/runningInstances';
import { waitUntil } from '@/test/waitUntil';

const installContent = vi.hoisted(() => vi.fn());

vi.mock('@/platform/ipc', () => ({
  instanceCommands: { installContent },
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
          <RunningInstancesContext value={runningInstancesValue()}>
            <Install />
          </RunningInstancesContext>
        </I18nProvider>
      </QueryClientProvider>
    ),
    container,
  );

  return install;
};

/** Starts two installs, each from a task of its own as two clicks are; the second never ends. */
const installTwo = async () => {
  let end!: { resolve: () => void; reject: (error: unknown) => void };
  installContent
    .mockReturnValueOnce(
      new Promise<void>((resolve, reject) => (end = { resolve, reject })),
    )
    .mockReturnValueOnce(new Promise(() => {}));
  const install = mountInstall();
  const nextTask = () => new Promise((resolve) => setTimeout(resolve));

  for (const name of ['Cobblemon', 'Prominence']) {
    void install.mutate({ payload: modpack(name), name })?.catch(() => {});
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

  it('should tell of a finished install when another one is still running', async () => {
    const first = await installTwo();

    first.resolve();

    await waitUntil(() =>
      expect(document.body.textContent).toContain('Installed: Cobblemon'),
    );
  });
});
