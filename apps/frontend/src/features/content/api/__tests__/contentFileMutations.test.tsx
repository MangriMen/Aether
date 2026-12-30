import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Errors from '@/features/errors';
import type * as Settings from '@/features/settings';
import type * as Ipc from '@/platform/ipc';
import type * as UiKit from '@/shared/ui-kit';

import { newQueryClient, setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const mocks = vi.hoisted(() => ({
  enableContents: vi.fn(),
  disableContents: vi.fn(),
  removeContents: vi.fn(),
  importContents: vi.fn(),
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
  useRemoveContents,
} from '../contentFileMutations';

const { mount } = setupQueryTest();

// What the contents of the instance are read under.
const CONTENTS = ['content', 'instance', 'one'];

beforeEach(() => {
  vi.clearAllMocks();
  Object.values(mocks).forEach((mock) => mock.mockResolvedValue(undefined));
});

const setup = () => {
  let actions!: {
    enable: ReturnType<typeof useEnableContents>;
    disable: ReturnType<typeof useDisableContents>;
    remove: ReturnType<typeof useRemoveContents>;
    import: ReturnType<typeof useImportContents>;
  };
  const client = newQueryClient();

  client.setQueryData(CONTENTS, []);
  mount(() => {
    actions = {
      enable: useEnableContents(),
      disable: useDisableContents(),
      remove: useRemoveContents(),
      import: useImportContents(),
    };

    return null;
  }, client);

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

  it('imports files of a type, says so and reads the contents again', async () => {
    const view = setup();

    await view.actions.import.mutate({ ...ARGS, type: 'mod' });

    expect(mocks.importContents).toHaveBeenCalledWith(
      ARGS.id,
      'mod',
      ARGS.paths,
    );
    await waitUntil(() => expect(view.isReadAgain()).toBe(true));
    expect(mocks.showToast).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ variant: 'success' }),
    );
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
