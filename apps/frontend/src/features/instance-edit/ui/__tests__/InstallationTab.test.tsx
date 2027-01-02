import { render } from '@solidjs/web';
import { createRoot, createSignal, flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Instance, InstanceInstallStage } from '@/features/instance';
import type * as InstanceFeature from '@/features/instance';
import type * as InstancePackFeature from '@/features/instance-pack';
import type * as I18n from '@/shared/i18n';

import { GlobalDialogRenderer, useGlobalDialog } from '@/shared/dialogs';
import { letMutationsRun, waitUntil } from '@/test/waitUntil';

import { InstallationTab } from '../InstallationTab';

const mutations = vi.hoisted(() => ({
  install: vi.fn(),
  update: vi.fn(),
  updatePack: vi.fn(),
  chooseOptionalFiles: vi.fn(),
  refetch: vi.fn(),
  showPackFiles: vi.fn(),
}));

/** What the check for updates and the list of the pack's files answer. */
const answers = vi.hoisted(() => ({
  packFiles: undefined as unknown[] | undefined,
  check: undefined as unknown,
  failed: false,
  pending: false,
  listingFor: undefined as 'update' | 'choice' | undefined,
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

vi.mock('@/features/instance-pack', async (importOriginal) => ({
  ...(await importOriginal<typeof InstancePackFeature>()),
  showPackFiles: mutations.showPackFiles,
  usePackFiles: () => ({ data: () => answers.packFiles }),
  useUpdateInstance: () => ({ mutate: mutations.update }),
  useAskedPackUpdate: () => ({
    listingFor: () => answers.listingFor,
    updatePack: mutations.updatePack,
    chooseOptionalFiles: mutations.chooseOptionalFiles,
  }),
}));

vi.mock('@/shared/i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof I18n>()),
  useTranslation: () => [{ t: (key: string) => key, locale: () => 'en' }],
}));

vi.mock('@/features/content', () => ({
  instanceToContentGetParams: () => undefined,
  useContent: () => ({
    data: () => ({ name: 'Cool Pack' }),
    isLoading: () => false,
  }),
  ContentVersionTypeBadge: () => null,
  useContentVersions: () => ({
    data: () => [
      {
        id: 'v1',
        versionNumber: '1.2.3',
        gameVersions: ['1.21.4'],
        loaders: ['vanilla'],
        datePublished: '2026-02-01T00:00:00Z',
      },
      {
        id: 'v0',
        versionNumber: '1.0.0',
        gameVersions: ['1.21.4'],
        loaders: ['vanilla'],
        datePublished: '2026-01-01T00:00:00Z',
      },
      {
        id: 'v2',
        versionNumber: '2.0.0',
        gameVersions: ['1.21.4'],
        loaders: ['vanilla'],
        datePublished: '2026-03-01T00:00:00Z',
      },
      {
        id: 'v4',
        versionNumber: '4.0.0',
        gameVersions: ['1.20.1'],
        loaders: ['fabric'],
        datePublished: '2026-05-01T00:00:00Z',
      },
      {
        id: 'v3',
        versionNumber: '3.0.0',
        gameVersions: ['1.21.4', '1.21.5'],
        loaders: ['vanilla'],
        datePublished: '2026-04-01T00:00:00Z',
      },
    ],
    isFailed: () => false,
    refetch: () => {},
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

afterEach(() => {
  dispose?.();
  dispose = undefined;
  mutations.install.mockReset();
  mutations.update.mockReset();
  mutations.updatePack.mockReset();
  mutations.chooseOptionalFiles.mockReset();
  mutations.refetch.mockReset();
  mutations.showPackFiles.mockReset();
  answers.packFiles = undefined;
  answers.check = undefined;
  answers.failed = false;
  answers.pending = false;
  answers.listingFor = undefined;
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

  it('should_not_repair_when_the_repair_is_refused', async () => {
    const container = mount('not_installed');

    button(container, 'common.repair')?.click();
    flush();
    const dialog = () =>
      document.querySelector('[role="dialog"], [role="alertdialog"]');
    button(dialog()!, 'common.cancel')?.click();
    await waitUntil(() => expect(dialog()).toBeNull());
    await letMutationsRun();

    expect(mutations.install).not.toHaveBeenCalled();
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

  describe('a pack its plugin updates', () => {
    const OPTIONAL = 'instance.optionalFiles.title';

    it('should_leave_the_questions_to_the_update_by_the_plugin', () => {
      answers.check = { status: 'unknown' };
      const container = mount('installed', PACK);

      button(container, 'common.update')!.click();
      button(container, OPTIONAL)!.click();

      for (const ask of [mutations.updatePack, mutations.chooseOptionalFiles]) {
        expect(ask).toHaveBeenCalledExactlyOnceWith(
          'instance-1',
          expect.any(Function),
        );
      }

      expect(mutations.update).not.toHaveBeenCalled();
    });

    it('should_call_the_question_off_when_the_card_is_left', () => {
      answers.check = { status: 'unknown' };
      const container = mount('installed', PACK);

      button(container, 'common.update')!.click();
      const isWanted = mutations.updatePack.mock.calls[0]![1] as () => boolean;
      expect(isWanted()).toBe(true);
      dispose?.();
      dispose = undefined;

      expect(isWanted()).toBe(false);
    });

    // The pressed one keeps the focus: the question gives it back there.
    it('should_block_both_while_the_optional_files_are_listed', () => {
      answers.check = { status: 'unknown' };
      answers.listingFor = 'choice';
      const container = mount('installed', PACK);

      expect(button(container, 'common.update')!.disabled).toBe(true);
      expect(button(container, OPTIONAL)!.disabled).toBe(false);
      expect(button(container, OPTIONAL)!.ariaDisabled).toBe('true');
    });

    it('should_offer_no_optional_files_when_the_launcher_updates_the_pack', () => {
      answers.check = { status: 'up_to_date', versionId: 'v1' };
      const container = mount('installed', PACK);

      expect(button(container, OPTIONAL)).toBeUndefined();
    });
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

  describe('versions', () => {
    const CHOOSE = 'instance.instanceSettings.chooseVersion';
    const WARNING = 'instance.instanceSettings.downgradeWarning';

    const versionButton = (label: string) =>
      document.querySelector<HTMLButtonElement>(
        `button[aria-label="${label}"]`,
      )!;

    const openVersions = () => {
      answers.check = { status: 'up_to_date', versionId: 'v1' };
      const container = mount('installed', PACK);
      button(container, CHOOSE)?.click();
      flush();
    };

    /** The question asked over the list of the versions. */
    const question = () => {
      flush();
      return [
        ...document.querySelectorAll('[role="dialog"], [role="alertdialog"]'),
      ].at(-1)!;
    };

    it('should_install_an_older_version_when_the_warned_user_agrees', async () => {
      openVersions();

      versionButton('common.install: 1.0.0').click();
      expect(question().textContent).toContain(WARNING);
      expect(mutations.update).not.toHaveBeenCalled();
      button(question(), 'common.install')?.click();

      await waitUntil(() =>
        expect(mutations.update).toHaveBeenCalledExactlyOnceWith({
          id: 'instance-1',
          version: 'v0',
        }),
      );
    });

    it('should_not_warn_when_the_version_is_newer', () => {
      openVersions();

      versionButton('common.install: 2.0.0').click();

      expect(question().textContent).toContain('installVersionTitle');
      expect(question().textContent).not.toContain(WARNING);
    });

    it('should_tell_of_the_game_when_the_version_is_for_another_one', () => {
      openVersions();

      versionButton('common.install: 4.0.0').click();

      expect(question().textContent).toContain('updateChangesGame');
    });

    it('should_reinstall_when_the_installed_version_is_chosen', () => {
      openVersions();

      versionButton('instance.instanceSettings.reinstall: 1.2.3').click();

      expect(question().textContent).toContain('reinstallTitle');
      expect(question().textContent).not.toContain(WARNING);
    });

    it('should_install_nothing_when_the_game_starts_over_the_list', () => {
      openVersions();

      setRunning({ isLoading: false, isRunning: true });
      flush();

      expect(versionButton('common.install: 2.0.0').disabled).toBe(true);
    });

    it('should_offer_the_versions_when_the_check_failed', () => {
      answers.failed = true;
      const container = mount('installed', PACK);

      expect(button(container, CHOOSE)?.disabled).toBe(false);
    });

    it('should_offer_no_versions_when_a_plugin_updates_the_pack', () => {
      answers.check = { status: 'unknown' };
      const container = mount('installed', PACK);

      expect(button(container, CHOOSE)).toBeUndefined();
    });

    it('should_offer_no_versions_when_the_instance_is_not_installed', () => {
      const container = mount('not_installed', PACK);

      expect(button(container, CHOOSE)).toBeUndefined();
    });
  });
});
