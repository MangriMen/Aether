import { flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type * as Settings from '@/features/settings';
import type { ContentInstallDto } from '@/platform/bindings/instance';

import { useContentInstallStore } from '@/features/content';
import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';
import { WithRunningInstances } from '@/test/WithRunningInstances';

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

const view = setupQueryTest();

const mountInstaller = () => {
  let installer!: ReturnType<typeof useContentInstaller>;

  const Installer = () => {
    installer = useContentInstaller(
      { instanceId: undefined, providerId, filters: undefined },
      () => [],
    );

    return null;
  };

  view.mount(() => (
    <WithRunningInstances>
      <Installer />
    </WithRunningInstances>
  ));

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
  vi.clearAllMocks();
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
