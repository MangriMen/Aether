import { render } from '@solidjs/web';
import { createRoot, createSignal, flush } from 'solid-js';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { Instance, InstanceInstallStage } from '@/features/instance';
import type * as InstanceFeature from '@/features/instance';

import { GlobalDialogRenderer, useGlobalDialog } from '@/shared/dialogs';
import { waitUntil } from '@/test/waitUntil';

import { InstallationTab } from '../InstallationTab';

const mutations = vi.hoisted(() => ({
  install: vi.fn(),
  update: vi.fn(),
  refetch: vi.fn(),
  showPackFiles: vi.fn(),
}));

/** What the check for updates and the list of the pack's files answer. */
const answers = vi.hoisted(() => ({
  packFiles: undefined as unknown[] | undefined,
  check: undefined as unknown,
  failed: false,
  pending: false,
}));

// A signal, as the running games are a store: the card follows a game that starts.
const [running, setRunning] = createRoot(() =>
  createSignal<{ isLoading: boolean; isRunning: boolean } | undefined>(
    undefined,
  ),
);

vi.mock('@/features/instance', async (importOriginal) => ({
  ...(await importOriginal<typeof InstanceFeature>()),
  useInstallInstance: () => ({ mutate: mutations.install }),
  usePackUpdate: () => ({
    data: () => answers.check,
    isFailed: () => answers.failed,
    isPending: () => answers.pending,
    refetch: mutations.refetch,
  }),
  useRunningInstancesContext: () => [{}, { get: () => running() }],
}));

vi.mock('@/features/instance-pack', () => ({
  showPackFiles: mutations.showPackFiles,
  usePackFiles: () => ({ data: () => answers.packFiles }),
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
    data: () => [
      { id: 'v1', versionNumber: '1.2.3' },
      {
        id: 'v2',
        versionNumber: '2.0.0',
        gameVersions: ['1.21.4'],
        loaders: ['vanilla'],
      },
      {
        id: 'v4',
        versionNumber: '4.0.0',
        gameVersions: ['1.20.1'],
        loaders: ['fabric'],
      },
      {
        id: 'v3',
        versionNumber: '3.0.0',
        gameVersions: ['1.21.4', '1.21.5'],
        loaders: ['vanilla'],
      },
    ],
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
  packPending = false,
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
    packPending,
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
  mutations.refetch.mockReset();
  mutations.showPackFiles.mockReset();
  answers.packFiles = undefined;
  answers.check = undefined;
  answers.failed = false;
  answers.pending = false;
  setRunning(undefined);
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

  it('should_block_repair_when_the_pack_is_not_delivered', () => {
    const container = mount('not_installed', PACK, true);

    expect(button(container, 'common.repair')?.disabled).toBe(true);
  });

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

  it('should_offer_the_choice_of_files_while_there_are_any', () => {
    answers.packFiles = [{}, {}];
    const container = mount('installed', PACK);

    button(container, 'instance.packFiles.available')?.click();

    expect(mutations.showPackFiles).toHaveBeenCalledExactlyOnceWith(
      'instance-1',
    );
  });

  it('should_offer_no_choice_of_files_when_there_are_none', () => {
    answers.packFiles = [];
    const container = mount('installed', PACK);

    expect(button(container, 'instance.packFiles.available')).toBeUndefined();
  });

  const openDialog = () => {
    flush();
    return document.querySelector('[role="dialog"], [role="alertdialog"]')!;
  };

  it('should_update_to_the_checked_version_when_confirmed', async () => {
    answers.check = {
      status: 'available',
      versionId: 'v2',
      versionName: '2.0.0',
      gameVersion: '1.21.4',
      modLoader: 'vanilla',
    };
    const container = mount('installed', PACK);

    expect(container.textContent).toContain('Cool Pack');
    expect(container.textContent).toContain('1.2.3');
    expect(container.textContent).toContain(
      'instance.instanceSettings.versionAvailable',
    );

    button(container, 'common.update')?.click();
    const dialog = openDialog();
    expect(dialog.textContent).not.toContain('updateChangesGame');
    expect(mutations.update).not.toHaveBeenCalled();

    button(dialog, 'common.update')?.click();
    await waitUntil(() =>
      expect(mutations.update).toHaveBeenCalledExactlyOnceWith({
        id: 'instance-1',
        version: 'v2',
      }),
    );
  });

  it('should_warn_when_the_new_version_is_for_another_game', () => {
    answers.check = {
      status: 'available',
      versionId: 'v4',
      gameVersion: '1.20.1',
      modLoader: 'fabric',
    };
    const container = mount('installed', PACK);

    button(container, 'common.update')?.click();

    expect(openDialog().textContent).toContain('updateChangesGame');
  });

  it('should_not_promise_a_game_when_the_new_version_lists_several', () => {
    answers.check = {
      status: 'available',
      versionId: 'v3',
      gameVersion: '1.21.4',
      modLoader: 'vanilla',
    };
    const container = mount('installed', PACK);

    button(container, 'common.update')?.click();

    expect(openDialog().textContent).toContain('updateMayChangeGame');
  });

  it('should_disable_update_while_the_check_is_running', () => {
    answers.pending = true;
    const container = mount('installed', PACK);

    expect(button(container, 'common.update')?.disabled).toBe(true);
  });

  it('should_offer_a_reinstall_when_the_latest_version_is_installed', () => {
    answers.check = { status: 'up_to_date', versionId: 'v1' };
    const container = mount('installed', PACK);

    expect(container.textContent).toContain(
      'instance.instanceSettings.latestVersion',
    );
    expect(button(container, 'common.update')).toBeUndefined();
    expect(
      button(container, 'instance.instanceSettings.reinstall'),
    ).toBeDefined();
  });

  it('should_not_update_when_the_question_is_denied', async () => {
    const container = mount('installed', PACK);

    button(container, 'common.update')?.click();
    button(openDialog(), 'common.cancel')?.click();
    flush();
    await Promise.resolve();

    expect(mutations.update).not.toHaveBeenCalled();
  });

  it('should_update_without_a_version_when_the_check_failed', async () => {
    answers.failed = true;
    const container = mount('installed', PACK);

    button(container, 'common.retry')?.click();
    expect(mutations.refetch).toHaveBeenCalledOnce();

    button(container, 'common.update')?.click();
    const dialog = openDialog();
    expect(dialog.textContent).toContain('updateUncheckedDescription');
    button(dialog, 'common.update')?.click();

    await waitUntil(() =>
      expect(mutations.update).toHaveBeenCalledExactlyOnceWith({
        id: 'instance-1',
        version: undefined,
      }),
    );
  });

  it('should_not_update_when_the_game_started_while_the_question_was_open', async () => {
    const container = mount('installed', PACK);

    button(container, 'common.update')?.click();
    const dialog = openDialog();
    setRunning({ isLoading: false, isRunning: true });
    flush();
    button(dialog, 'common.update')?.click();
    flush();
    await new Promise((resolve) => setTimeout(resolve));

    expect(mutations.update).not.toHaveBeenCalled();
  });

  it('should_disable_update_when_the_instance_is_not_installed', () => {
    const container = mount('not_installed', PACK);

    expect(button(container, 'common.update')?.disabled).toBe(true);
  });
});
