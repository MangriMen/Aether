import { createRouter, memoryHistory } from '@solidjs/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { closeDialog, GlobalDialogRenderer } from '@/shared/dialogs';
import { button } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

import type { ContentContextType } from '../../model/contentContext';
import type { ContentItem } from '../../model/contentItem';

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  checkCompatibility: vi.fn(),
  listContentVersion: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    instanceCommands: {
      ...original.instanceCommands,
      list: mocks.list,
      checkCompatibility: mocks.checkCompatibility,
      listContentVersion: mocks.listContentVersion,
    },
  };
});

import { ContentContext } from '../../model/contentContext';
import { useInstallContentDialog } from '../useInstallContentDialog';

const queryTest = setupQueryTest();

const item = {
  id: 'c1',
  name: 'Sodium',
  contentType: 'mod',
  loaders: ['fabric'],
  gameVersions: ['1.21.4', '1.20.1'],
} as unknown as ContentItem;

const version = (
  id: string,
  gameVersions: string[],
  datePublished: string,
) => ({
  id,
  contentId: 'c1',
  versionNumber: id,
  versionType: 'release',
  gameVersions,
  loaders: ['fabric'],
  datePublished,
  downloads: '0',
  files: [],
  dependencies: [],
});

const provider = { pluginId: 'aether', capabilityId: 'modrinth' };

beforeEach(() => {
  mocks.list.mockReset().mockResolvedValue([
    {
      id: 'i1',
      name: 'Stone age',
      gameVersion: '1.21.4',
      loader: 'fabric',
      created: '2026-01-01T00:00:00Z',
      timePlayed: '0',
    },
  ]);
  mocks.checkCompatibility.mockReset();
  mocks.listContentVersion
    .mockReset()
    .mockResolvedValue([
      version('old', ['1.20.1'], '2025-01-01T00:00:00Z'),
      version('new', ['1.21.4'], '2026-01-01T00:00:00Z'),
    ]);
});

type Asked = Parameters<ReturnType<typeof useInstallContentDialog>['open']>[1];

// The dialogs are a store of the module: one left open would be drawn by the next test.
afterEach(() => {
  closeDialog('installContent');
  closeDialog('unsuitableContent');
});

const press = async (asked?: Asked) => {
  const installContent = vi.fn();
  const context: ContentContextType = [
    { providerId: provider, filters: { gameVersions: ['1.20.1'] } },
    {
      installContent,
      isInstalled: () => false,
      isInstalling: () => false,
      installedVersion: () => undefined,
    },
  ];

  const Opener = () => {
    const { open } = useInstallContentDialog();

    return <button onClick={() => void open(item, asked)}>Open</button>;
  };

  const Page = () => (
    <ContentContext value={context}>
      <Opener />
      <GlobalDialogRenderer />
    </ContentContext>
  );
  const Router = createRouter({
    history: memoryHistory('/'),
    routes: [{ path: '*', component: Page }],
  });

  const { container } = queryTest.mount(() => <Router />);
  container.querySelector('button')!.click();

  const row = () =>
    [...document.querySelectorAll('li')].find((li) =>
      li.textContent.includes('Stone age'),
    )!;

  await waitUntil(() => expect(row()).toBeDefined());
  row().querySelector('button')!.click();

  return installContent;
};

describe('useInstallContentDialog', () => {
  it('should_check_and_install_the_version_it_was_opened_with', async () => {
    mocks.checkCompatibility.mockResolvedValue({ i1: { isCompatible: true } });

    const installContent = await press(
      version('new', ['1.21.4'], '2026-01-01T00:00:00Z') as never,
    );

    expect(mocks.checkCompatibility).toHaveBeenCalledWith(
      ['i1'],
      expect.objectContaining({ versionId: 'new' }),
    );
    // What comes along is asked first.
    await waitUntil(() =>
      expect(installContent).toHaveBeenCalledExactlyOnceWith(
        item,
        'i1',
        'new',
        provider,
      ),
    );
  });

  it('should_install_the_version_the_filters_offer_for_an_unfit_instance', async () => {
    mocks.checkCompatibility.mockResolvedValue({ i1: { isCompatible: false } });
    // None is for the instance, so the filters of the page decide.
    mocks.listContentVersion.mockResolvedValue([
      version('old', ['1.20.1'], '2025-01-01T00:00:00Z'),
      version('new', ['1.21.5'], '2026-01-01T00:00:00Z'),
    ]);

    const installContent = await press();
    const anyway = () => button(document.body, 'Install anyway');

    await waitUntil(() => expect(anyway()?.disabled).toBe(false));
    anyway()!.click();

    expect(installContent).toHaveBeenCalledExactlyOnceWith(
      item,
      'i1',
      'old',
      provider,
    );
  });
});
