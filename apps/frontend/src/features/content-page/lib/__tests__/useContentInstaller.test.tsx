import { render } from '@solidjs/web';
import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type * as Settings from '@/features/settings';
import type { ContentInstallDto } from '@/platform/bindings/instance';

import { useContentInstallStore } from '@/features/content';
import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';
import { waitUntil } from '@/test/waitUntil';

import { useContentInstaller } from '../useContentInstaller';

const installContent = vi.hoisted(() => vi.fn());

vi.mock('@/platform/ipc', () => ({
  instanceCommands: { installContent },
}));

vi.mock('@/features/settings', async (importOriginal) => ({
  ...(await importOriginal<typeof Settings>()),
  useSettingsSearchParams: () => ({ open: vi.fn() }),
}));

const providerId = { pluginId: 'aether', capabilityId: 'modrinth' };

let dispose: (() => void) | undefined;

const mountInstaller = () => {
  let installer!: ReturnType<typeof useContentInstaller>;
  const container = document.createElement('div');
  document.body.append(container);
  dispose = render(
    () => (
      <QueryClientProvider client={new QueryClient()}>
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          {(() => {
            installer = useContentInstaller(
              { instanceId: undefined, providerId, filters: undefined },
              () => [],
            );
            return null;
          })()}
        </I18nProvider>
      </QueryClientProvider>
    ),
    container,
  );

  return installer;
};

const setRunning = (installs: ContentInstallDto[]) => {
  const [, setStore] = useContentInstallStore();
  setStore((store) => {
    store.installs = Object.fromEntries(
      installs.map((install) => [install.installId, install]),
    );
  });
  flush();
};

afterEach(() => {
  setRunning([]);
  dispose?.();
  dispose = undefined;
  vi.clearAllMocks();
  document.body.replaceChildren();
});

describe('useContentInstaller isInstalling', () => {
  it('tells of the installs the backend runs', () => {
    const { isInstalling } = mountInstaller();

    setRunning([
      { installId: '1', providerId, contentId: 'sodium', instanceId: 'a' },
      { installId: '2', providerId, contentId: 'pack', instanceId: null },
    ]);

    expect(isInstalling('sodium', 'a')).toBe(true);
    expect(isInstalling('sodium', undefined)).toBe(true);
    expect(isInstalling('sodium', 'b')).toBe(false);
    expect(isInstalling('pack', 'b')).toBe(true);
    expect(isInstalling('iris', undefined)).toBe(false);
  });

  it('tells of an install of its own at once', async () => {
    installContent.mockReturnValue(new Promise(() => {}));
    const { installContent: start, isInstalling } = mountInstaller();

    start(
      {
        id: 'pack',
        name: 'Cobblemon',
        contentType: 'modpack',
      } as Parameters<typeof start>[0],
      undefined,
      undefined,
    );

    await waitUntil(() => expect(isInstalling('pack', 'b')).toBe(true));
    expect(isInstalling('sodium', undefined)).toBe(false);
  });
});
