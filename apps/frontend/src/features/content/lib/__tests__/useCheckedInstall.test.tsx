import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { GlobalDialogRenderer } from '@/shared/dialogs';
import { deferred } from '@/test/deferred';
import { button, buttonNames } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';
import { letMutationsRun, waitUntil } from '@/test/waitUntil';

import type { ContentContextType } from '../../model/contentContext';
import type { ContentFilters, ContentItem } from '../../model/contentItem';

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  checkCompatibility: vi.fn(),
  listContentVersion: vi.fn(),
  getPlugin: vi.fn(),
  previewContentInstall: vi.fn(),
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
      previewContentInstall: mocks.previewContentInstall,
    },
    pluginsCommands: { ...original.pluginsCommands, get: mocks.getPlugin },
  };
});

import { ContentContext } from '../../model/contentContext';
import { ContentInstallButton } from '../../ui/ContentInstallButton';
import { useContentItemActions } from '../useContentItemActions';

const queryTest = setupQueryTest();

const item = {
  id: 'c1',
  name: 'Create',
  contentType: 'mod',
  loaders: ['forge'],
  gameVersions: ['1.21.4'],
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
  loaders: ['forge'],
  datePublished,
  downloads: '0',
  files: [],
});

const provider = { pluginId: 'aether', capabilityId: 'modrinth' };
const plugin = { pluginId: 'other', capabilityId: 'catalog' };

const previewWith = (status: string) => ({
  versionId: 'new',
  dependencies: [
    {
      contentId: 'lib',
      versionId: null,
      fileName: 'lib.jar',
      contentPath: null,
      status,
    },
  ],
});

beforeEach(() => {
  mocks.previewContentInstall
    .mockReset()
    .mockResolvedValue(previewWith('install'));
  mocks.list.mockReset().mockResolvedValue([
    {
      id: 'i1',
      name: 'Stone age',
      gameVersion: '1.21.4',
      loader: 'fabric',
      timePlayed: '0',
    },
  ]);
  mocks.checkCompatibility
    .mockReset()
    .mockResolvedValue({ i1: { isCompatible: false } });
  mocks.listContentVersion
    .mockReset()
    .mockResolvedValue([
      version('old', ['1.20.1'], '2025-01-01T00:00:00Z'),
      version('new', ['1.21.4'], '2026-01-01T00:00:00Z'),
    ]);
  mocks.getPlugin.mockReset().mockResolvedValue({
    manifest: { metadata: { id: 'other' } },
    capabilities: {
      contentProviders: [{ id: 'catalog', handlers: {} }],
    },
  });
});

const Item = () => {
  const { isInstalled, isInstalling, misfit, requestInstall } =
    useContentItemActions(() => item);

  return (
    <ContentInstallButton
      isInstalled={isInstalled()}
      isInstalling={isInstalling()}
      misfit={misfit()}
      onClick={() => void requestInstall()}
    />
  );
};

const mount = (providerId: typeof provider, filters?: ContentFilters) => {
  const installContent = vi.fn();
  const context: ContentContextType = [
    { instanceId: 'i1', providerId, filters },
    {
      installContent,
      isInstalled: () => false,
      isInstalling: () => false,
      installedVersion: () => undefined,
    },
  ];

  const { container } = queryTest.mount(() => (
    <ContentContext value={context}>
      <Item />
      <GlobalDialogRenderer />
    </ContentContext>
  ));

  return { installContent, trigger: () => container.querySelector('button')! };
};

const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');

describe('installing content that does not fit', () => {
  it('should_say_why_and_install_the_offered_version_only_when_told', async () => {
    const { installContent, trigger } = mount(provider);

    await waitUntil(() =>
      expect(trigger().getAttribute('aria-label')).toBe('Install. Needs Forge'),
    );
    trigger().click();

    await waitUntil(() =>
      expect(buttonNames(dialog()!)).toContain('Install anyway'),
    );
    expect(installContent).not.toHaveBeenCalled();
    expect(dialog()!.textContent).toContain(
      'It needs Forge, and the instance is on Fabric.',
    );

    await waitUntil(() =>
      expect(button(dialog()!, 'Install anyway')!.disabled).toBe(false),
    );
    button(dialog()!, 'Install anyway')!.click();

    expect(installContent).toHaveBeenCalledExactlyOnceWith(
      { id: 'c1', contentType: 'mod', name: 'Create' },
      'i1',
      'new',
      provider,
    );
  });

  it('should_judge_by_the_instance_and_offer_by_the_filters_when_the_locks_are_off', async () => {
    const { installContent, trigger } = mount(provider, {
      unlockedGameVersion: true,
      unlockedLoader: true,
      gameVersions: ['1.20.1'],
      loaders: ['forge'],
    });

    // What is filtered by is not what the content is judged against.
    await waitUntil(() =>
      expect(trigger().getAttribute('aria-label')).toBe('Install. Needs Forge'),
    );
    trigger().click();

    await waitUntil(() =>
      expect(button(dialog()!, 'Install anyway')?.disabled).toBe(false),
    );
    button(dialog()!, 'Install anyway')!.click();

    // The newest passing the filters, though a newer one is for the instance's version.
    expect(installContent).toHaveBeenCalledExactlyOnceWith(
      { id: 'c1', contentType: 'mod', name: 'Create' },
      'i1',
      'old',
      provider,
    );
  });

  it('should_install_at_once_with_no_warning_when_the_source_cannot_check', async () => {
    mocks.checkCompatibility.mockRejectedValue({
      type: 'instance',
      payload: { code: 'UNSUPPORTED_OPERATION' },
    });
    const { installContent, trigger } = mount(plugin);

    await waitUntil(() => expect(mocks.getPlugin).toHaveBeenCalled());
    // The instance arrives a little later: without it there is nothing to check.
    await letMutationsRun();
    expect(trigger().getAttribute('aria-label')).toBeNull();
    trigger().click();

    await waitUntil(() => expect(installContent).toHaveBeenCalled());
    expect(mocks.checkCompatibility).toHaveBeenCalled();
    expect(dialog()).toBeNull();
  });

  it('should_only_warn_when_the_source_lists_no_versions', async () => {
    mocks.listContentVersion.mockRejectedValue({
      type: 'instance',
      payload: { code: 'UNSUPPORTED_OPERATION' },
    });
    mocks.getPlugin.mockResolvedValue({
      manifest: { metadata: { id: 'other' } },
      capabilities: {
        contentProviders: [
          { id: 'catalog', handlers: { checkCompatibility: 'check' } },
        ],
      },
    });
    const { installContent, trigger } = mount(plugin);

    // Amber once the instance and the plugin are there.
    await waitUntil(() =>
      expect(trigger().getAttribute('aria-label')).not.toBeNull(),
    );
    trigger().click();

    await waitUntil(() => {
      expect(dialog()).not.toBeNull();
      expect(button(dialog()!, 'Install anyway')!.disabled).toBe(false);
      expect(dialog()!.textContent).not.toContain('Version');
    });
    button(dialog()!, 'Install anyway')!.click();

    expect(installContent).toHaveBeenCalledExactlyOnceWith(
      { id: 'c1', contentType: 'mod', name: 'Create' },
      'i1',
      undefined,
      plugin,
    );
  });
});

describe('installing content that fits and needs other mods', () => {
  beforeEach(() => {
    mocks.checkCompatibility.mockResolvedValue({ i1: { isCompatible: true } });
  });

  const press = async () => {
    const mounted = mount(provider);

    // The instance arrives a little later: without it there is nothing to ask about.
    await waitUntil(() =>
      expect(mounted.trigger().getAttribute('aria-label')).not.toBeNull(),
    );
    mounted.trigger().click();

    return mounted;
  };

  const asked = () =>
    waitUntil(() => expect(button(dialog()!, 'Install')).toBeDefined());

  it.each(['missing', 'disabled', 'incompatible'])(
    'asks first about a needed mod that is %s, and installs once when told',
    async (status) => {
      mocks.previewContentInstall.mockResolvedValue(previewWith(status));
      const { installContent } = await press();

      await asked();
      expect(installContent).not.toHaveBeenCalled();
      button(dialog()!, 'Install')!.click();
      await letMutationsRun();

      expect(installContent).toHaveBeenCalledOnce();
    },
  );

  it('installs nothing when the question is cancelled', async () => {
    mocks.previewContentInstall.mockResolvedValue(previewWith('missing'));
    const { installContent } = await press();

    await asked();
    button(dialog()!, 'Cancel')!.click();
    await letMutationsRun();

    expect(installContent).not.toHaveBeenCalled();
  });

  it('installs once when pressed again while the preview is awaited', async () => {
    const answer = deferred<ReturnType<typeof previewWith>>();
    mocks.previewContentInstall.mockReturnValue(answer.promise);
    const { installContent, trigger } = await press();

    await waitUntil(() =>
      expect(mocks.previewContentInstall).toHaveBeenCalled(),
    );
    trigger().click();
    await letMutationsRun();
    answer.resolve(previewWith('install'));

    await waitUntil(() => expect(installContent).toHaveBeenCalled());
    await letMutationsRun();
    expect(installContent).toHaveBeenCalledOnce();
  });
});
