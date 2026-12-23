import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { Instance, InstanceInstallStage } from '@/features/instance';
import type * as InstanceFeature from '@/features/instance';

import { GlobalDialogRenderer, useGlobalDialog } from '@/shared/dialogs';
import { waitUntil } from '@/test/waitUntil';

import { InstallationTab } from '../InstallationTab';

const mutations = vi.hoisted(() => ({
  install: vi.fn(),
  update: vi.fn(),
}));

vi.mock('@/features/instance', async (importOriginal) => ({
  ...(await importOriginal<typeof InstanceFeature>()),
  useInstallInstance: () => ({ mutate: mutations.install }),
  useUpdateInstance: () => ({ mutate: mutations.update }),
}));

vi.mock('@/shared/i18n', () => ({
  useTranslation: () => [{ t: (key: string) => key }],
}));

vi.mock('@/features/content', () => ({
  instanceToContentGetParams: () => undefined,
  useContent: () => ({
    data: () => ({ name: 'Cool Pack' }),
    isLoading: () => false,
  }),
  useContentVersions: () => ({
    data: () => [{ id: 'v1', versionNumber: '1.2.3' }],
  }),
}));

const PACK: Instance['packInfo'] = {
  modpackId: 'pack-1',
  version: 'v1',
  providerId: { pluginId: 'plugin', capabilityId: 'modrinth' },
};

let dispose: (() => void) | undefined;

const mount = (
  installStage: InstanceInstallStage,
  packInfo: Instance['packInfo'] = null,
) => {
  const container = document.createElement('div');
  document.body.append(container);

  const instance = {
    id: 'instance-1',
    gameVersion: '1.21.4',
    loader: 'vanilla',
    loaderVersion: null,
    installStage,
    packInfo,
  } as Instance;

  dispose = render(
    () => (
      <>
        <InstallationTab
          instance={instance}
          editInstance={() => Promise.resolve()}
        />
        <GlobalDialogRenderer />
      </>
    ),
    container,
  );
  flush();

  return container;
};

const button = (root: ParentNode, label: string) =>
  [...root.querySelectorAll('button')].find(
    (element) => element.textContent?.trim() === label,
  );

// The image is sized by a ResizeObserver, which jsdom lacks.
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  mutations.install.mockReset();
  mutations.update.mockReset();
  document.body.innerHTML = '';

  const [, setStore] = useGlobalDialog();
  setStore((store) => {
    store.dialogs = {};
  });
  flush();
});

describe('InstallationTab', () => {
  it.each(['installing', 'pack_installing'] as const)(
    'should_block_repair_when_the_stage_is_%s',
    (stage) => {
      const container = mount(stage);

      expect(button(container, 'common.repair')?.disabled).toBe(true);
    },
  );

  it('should_repair_a_not_installed_instance_when_confirmed', async () => {
    const container = mount('not_installed');

    button(container, 'common.repair')?.click();
    flush();
    const dialog = document.querySelector(
      '[role="dialog"], [role="alertdialog"]',
    );
    button(dialog!, 'common.repair')?.click();
    await waitUntil(() =>
      expect(mutations.install).toHaveBeenCalledExactlyOnceWith({
        id: 'instance-1',
        force: true,
      }),
    );
  });

  it('should_show_no_modpack_card_when_the_instance_has_no_pack', () => {
    const container = mount('installed');

    expect(button(container, 'common.update')).toBeUndefined();
  });

  it('should_update_the_pack_when_update_is_clicked', () => {
    const container = mount('installed', PACK);

    expect(container.textContent).toContain('Cool Pack');
    expect(container.textContent).toContain('1.2.3');

    button(container, 'common.update')?.click();

    expect(mutations.update).toHaveBeenCalledExactlyOnceWith('instance-1');
  });

  it('should_disable_update_when_the_instance_is_not_installed', () => {
    const container = mount('not_installed', PACK);

    expect(button(container, 'common.update')?.disabled).toBe(true);
  });
});
