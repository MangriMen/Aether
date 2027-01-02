import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Errors from '@/features/errors';
import type * as Settings from '@/features/settings';
import type * as Ipc from '@/platform/ipc';
import type * as UiKit from '@/shared/ui-kit';

import { RunningInstancesContext } from '@/features/instance';
import { newQueryClient, setupQueryTest } from '@/test/queryTest';
import {
  runningInstancesValue,
  type RunningGameState,
} from '@/test/runningInstances';
import { waitUntil } from '@/test/waitUntil';

const mocks = vi.hoisted(() => ({
  enableContents: vi.fn(),
  disableContents: vi.fn(),
  removeContents: vi.fn(),
  importContents: vi.fn(),
  linkContentSources: vi.fn(),
  unlinkContentSource: vi.fn(),
  showError: vi.fn(),
  showToast: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<typeof Ipc>()),
  instanceCommands: {
    enableContents: mocks.enableContents,
    disableContents: mocks.disableContents,
    removeContents: mocks.removeContents,
    importContents: mocks.importContents,
    linkContentSources: mocks.linkContentSources,
    unlinkContentSource: mocks.unlinkContentSource,
  },
}));
vi.mock('@/features/errors', async (importOriginal) => ({
  ...(await importOriginal<typeof Errors>()),
  showError: mocks.showError,
}));
vi.mock('@/features/settings', async (importOriginal) => ({
  ...(await importOriginal<typeof Settings>()),
  useSettingsSearchParams: () => ({ open: vi.fn() }),
}));
vi.mock('@/shared/ui-kit', async (importOriginal) => ({
  ...(await importOriginal<typeof UiKit>()),
  showToast: mocks.showToast,
}));

import {
  useDisableContents,
  useEnableContents,
  useImportContents,
  useLinkContentSources,
  useRemoveContents,
  useUnlinkContentSource,
} from '../contentFileMutations';

const { mount } = setupQueryTest();

// What the contents of the instance are read under.
const CONTENTS = ['content', 'instance', 'one'];

beforeEach(() => {
  vi.clearAllMocks();
  Object.values(mocks).forEach((mock) => mock.mockResolvedValue(undefined));
});

const setup = (running: Record<string, RunningGameState> = {}) => {
  let actions!: {
    enable: ReturnType<typeof useEnableContents>;
    disable: ReturnType<typeof useDisableContents>;
    remove: ReturnType<typeof useRemoveContents>;
    import: ReturnType<typeof useImportContents>;
    link: ReturnType<typeof useLinkContentSources>;
    unlink: ReturnType<typeof useUnlinkContentSource>;
  };
  const client = newQueryClient();

  client.setQueryData(CONTENTS, []);

  const Actions = () => {
    actions = {
      enable: useEnableContents(),
      disable: useDisableContents(),
      remove: useRemoveContents(),
      import: useImportContents(),
      link: useLinkContentSources(),
      unlink: useUnlinkContentSource(),
    };

    return null;
  };

  mount(
    () => (
      <RunningInstancesContext
        value={runningInstancesValue({ instances: running })}
      >
        <Actions />
      </RunningInstancesContext>
    ),
    client,
  );

  /** Whether the contents on screen are to be read again. */
  const isReadAgain = () => !!client.getQueryState(CONTENTS)?.isInvalidated;

  return { actions, isReadAgain };
};

const ARGS = { id: 'one', paths: ['mods/a.jar', 'mods/b.jar'] };

describe('content mutations', () => {
  it.each([
    ['enable', 'enableContents', 'Failed to enable content'],
    ['disable', 'disableContents', 'Failed to disable content'],
  ] as const)(
    '%s changes the files, and reads them again even after a partial failure',
    async (name, command, title) => {
      const ok = setup();
      await ok.actions[name].mutate(ARGS);

      expect(mocks[command]).toHaveBeenCalledWith(ARGS.id, ARGS.paths);
      await waitUntil(() => expect(ok.isReadAgain()).toBe(true));
      expect(mocks.showError).not.toHaveBeenCalled();

      const err = new Error('one file is locked');
      mocks[command].mockRejectedValue(err);
      const failed = setup();
      await failed.actions[name].mutate(ARGS).catch(() => {});

      await waitUntil(() => expect(failed.isReadAgain()).toBe(true));
      expect(mocks.showError).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ title, err }),
      );
    },
  );

  it('removes the files and reads the contents again', async () => {
    const view = setup();

    await view.actions.remove.mutate(ARGS);

    expect(mocks.removeContents).toHaveBeenCalledWith(ARGS.id, ARGS.paths);
    await waitUntil(() => expect(view.isReadAgain()).toBe(true));
  });

  it('reports a failed removal', async () => {
    const err = new Error('locked');
    mocks.removeContents.mockRejectedValue(err);
    const view = setup();

    await view.actions.remove.mutate(ARGS).catch(() => {});

    await waitUntil(() =>
      expect(mocks.showError).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ title: 'Failed to remove content', err }),
      ),
    );
  });

  const storageFailure = (kind: string) => ({
    type: 'instance',
    payload: { code: 'STORAGE', payload: { cause: { type: 'io', kind } } },
  });
  const HELD_BY_GAME =
    'The file is in use by the running game. Close it and try again';

  it.each([
    ['one', 'resource_busy', HELD_BY_GAME],
    ['two', 'resource_busy', undefined],
    ['one', 'permission_denied', undefined],
  ])(
    'blames the game for a busy file only while it runs (%s runs, %s)',
    async (runningId, kind, description) => {
      mocks.removeContents.mockRejectedValue(storageFailure(kind));
      const view = setup({
        [runningId]: { isLoading: false, isRunning: true },
      });

      await view.actions.remove.mutate(ARGS).catch(() => {});

      await waitUntil(() =>
        expect(mocks.showError).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({ description }),
        ),
      );
    },
  );

  it.each([
    ['enable', 'enableContents', ['mods/a.jar'], ['mods/a.jar'], HELD_BY_GAME],
    [
      'disable',
      'disableContents',
      ['mods/a.jar', 'mods/b.jar'],
      ['mods/a.jar'],
      `Could not change mods/a.jar. ${HELD_BY_GAME}`,
    ],
    [
      'disable',
      'disableContents',
      ['mods/a.jar', 'mods/b.jar'],
      ['mods/a.jar', 'mods/b.jar'],
      'Could not change mods/a.jar, mods/b.jar. Some of the files are in use by the running game. Close it and try again',
    ],
  ] as const)(
    '%s blames the running game for a busy file, naming the ones of several that did not change',
    async (name, command, asked, failed, description) => {
      mocks[command].mockRejectedValue({
        type: 'instance',
        payload: {
          code: 'CONTENT_STATE_CHANGE_FAILED',
          payload: {
            paths: failed,
            cause: { type: 'io', kind: 'resource_busy' },
          },
        },
      });
      const view = setup({ one: { isLoading: false, isRunning: true } });

      await view.actions[name]
        .mutate({ id: 'one', paths: [...asked] })
        .catch(() => {});

      await waitUntil(() =>
        expect(mocks.showError).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({ description }),
        ),
      );
    },
  );

  const WITH_DEPENDENTS = {
    id: 'one',
    paths: ['mods/api.jar'],
    disable: ['mods/a.jar', 'mods/b.jar'],
  };

  it('should_disable_before_removing_when_dependents_are_given', async () => {
    const view = setup();

    await view.actions.remove.mutate(WITH_DEPENDENTS);

    expect(mocks.disableContents).toHaveBeenCalledWith(
      'one',
      WITH_DEPENDENTS.disable,
    );
    expect(mocks.removeContents).toHaveBeenCalledWith(
      'one',
      WITH_DEPENDENTS.paths,
    );
    expect(mocks.disableContents).toHaveBeenCalledBefore(mocks.removeContents);
    await waitUntil(() => expect(view.isReadAgain()).toBe(true));
  });

  it('should_remove_nothing_when_the_dependents_cannot_be_disabled', async () => {
    const err = {
      type: 'instance',
      payload: {
        code: 'CONTENT_STATE_CHANGE_FAILED',
        payload: {
          paths: ['mods/a.jar'],
          cause: { type: 'io', kind: 'resource_busy' },
        },
      },
    };
    mocks.disableContents.mockRejectedValue(err);
    const view = setup({ one: { isLoading: false, isRunning: true } });

    await view.actions.remove.mutate(WITH_DEPENDENTS).catch(() => {});

    await waitUntil(() =>
      expect(mocks.showError).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          title: 'Nothing was removed: not all dependents were disabled',
          err,
          description: `Could not change mods/a.jar. ${HELD_BY_GAME}`,
        }),
      ),
    );
    expect(mocks.removeContents).not.toHaveBeenCalled();
    expect(view.isReadAgain()).toBe(true);
  });

  it('should_tell_the_dependents_are_disabled_when_the_removal_fails', async () => {
    const err = new Error('locked');
    mocks.removeContents.mockRejectedValue(err);
    const view = setup();

    await view.actions.remove.mutate(WITH_DEPENDENTS).catch(() => {});

    // The reason stays: the title alone says what was done already.
    await waitUntil(() =>
      expect(mocks.showError).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          title:
            'Failed to remove content, the dependents are already disabled',
          err,
          description: undefined,
        }),
      ),
    );
  });

  it('should_read_the_contents_again_and_show_no_toast_when_their_sources_are_looked_up', async () => {
    const providerId = { pluginId: 'aether', capabilityId: 'modrinth' };
    const found = setup();

    await found.actions.link.mutate({ ...ARGS, providerId });

    expect(mocks.linkContentSources).toHaveBeenCalledWith(
      ARGS.id,
      providerId,
      ARGS.paths,
    );
    await waitUntil(() => expect(found.isReadAgain()).toBe(true));

    mocks.linkContentSources.mockRejectedValue(new Error('no network'));
    const failed = setup();
    await failed.actions.link.mutate({ ...ARGS, providerId }).catch(() => {});

    await waitUntil(() => expect(failed.isReadAgain()).toBe(true));
    expect(mocks.showError).not.toHaveBeenCalled();
  });

  it('should_read_the_contents_again_when_unlinking_succeeds_or_fails', async () => {
    const args = { id: 'one', path: 'mods/a.jar' };
    const ok = setup();

    await ok.actions.unlink.mutate(args);

    expect(mocks.unlinkContentSource).toHaveBeenCalledWith('one', 'mods/a.jar');
    await waitUntil(() => expect(ok.isReadAgain()).toBe(true));
    expect(mocks.showError).not.toHaveBeenCalled();

    const err = new Error('still installing');
    mocks.unlinkContentSource.mockRejectedValue(err);
    const failed = setup();
    await failed.actions.unlink.mutate(args).catch(() => {});

    await waitUntil(() => expect(failed.isReadAgain()).toBe(true));
    expect(mocks.showError).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        title: 'Failed to unlink the source',
        err,
        persistent: false,
      }),
    );
  });

  it('imports files of a type, shows no toast and reads the contents again', async () => {
    const view = setup();

    await view.actions.import.mutate({ ...ARGS, type: 'mod' });

    expect(mocks.importContents).toHaveBeenCalledWith(
      ARGS.id,
      'mod',
      ARGS.paths,
    );
    await waitUntil(() => expect(view.isReadAgain()).toBe(true));
    expect(mocks.showToast).not.toHaveBeenCalled();
    expect(mocks.showError).not.toHaveBeenCalled();
  });

  it('reports a failed import without claiming success', async () => {
    const err = new Error('not a jar');
    mocks.importContents.mockRejectedValue(err);
    const view = setup();

    await view.actions.import.mutate({ ...ARGS, type: 'mod' }).catch(() => {});

    await waitUntil(() =>
      expect(mocks.showError).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ title: 'Failed to import content', err }),
      ),
    );
    expect(mocks.showToast).not.toHaveBeenCalled();
  });
});
