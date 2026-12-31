import { createSignal, flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  ContentContextActions,
  ContentFilters,
  ContentItem,
  ProviderId,
} from '@/features/content';
import type { InstanceDto } from '@/platform/bindings/instance';

import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';
import { WithRunningInstances } from '@/test/WithRunningInstances';

const commands = vi.hoisted(() => ({
  list: vi.fn(),
  listContents: vi.fn(),
  installContent: vi.fn(),
}));
const showError = vi.hoisted(() => vi.fn());
const showToast = vi.hoisted(() => vi.fn());
const logError = vi.hoisted(() => vi.fn());

vi.mock('@/shared/ui-kit', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  showToast,
}));

vi.mock('@/shared/log', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  logError,
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  instanceCommands: commands,
}));

vi.mock('@/features/errors', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  showError,
}));

vi.mock('@/features/settings', () => ({
  SettingsTab: {},
  useSettingsSearchParams: () => ({ open: vi.fn() }),
}));

import { useContentContext } from '@/features/content';

import { ContentContextProvider } from '../ContentContextProvider';

const installs = deferredCalls<void>(commands.installContent);
const queryTest = setupQueryTest();

const providerId: ProviderId = {
  pluginId: 'plugin',
  capabilityId: 'provider',
};

const instance = (id: string, gameVersion = '1.21.4') =>
  ({
    id,
    name: id,
    gameVersion,
    loader: 'fabric',
    timePlayed: '0',
  }) as unknown as InstanceDto;

const installedFile = (version: string) => ({
  version,
  update: [{ providerId, info: { contentId: 'c1' } }],
});

const item = (contentType: ContentItem['contentType']) => ({
  id: 'c1',
  contentType,
  name: 'Sodium',
});

beforeEach(() => {
  showError.mockClear();
  showToast.mockClear();
  logError.mockClear();
  commands.installContent.mockClear();
  commands.list.mockResolvedValue([instance('a'), instance('b', '1.20.1')]);
  commands.listContents.mockResolvedValue({ a: {}, b: {} });
});

type Options = {
  instanceId?: string;
  providerId?: ProviderId | null;
  filters?: ContentFilters;
};

/** Shows which of the asked places install `c1`, and which version each instance has. */
const mount = async (options: Options = {}) => {
  let actions!: ContentContextActions;
  const [instanceId, setInstanceId] = createSignal(options.instanceId);
  const [provider, setProvider] = createSignal(
    options.providerId === null
      ? undefined
      : (options.providerId ?? providerId),
  );
  const [filters, setFilters] = createSignal(options.filters);

  const Probe = () => {
    actions = useContentContext()[1];

    const installing = () =>
      [undefined, 'a', 'b']
        .filter((id) => actions.isInstalling('c1', id))
        .map((id) => id ?? 'any')
        .join();

    const installed = () =>
      [undefined, 'a', 'b']
        .filter((id) => actions.isInstalled('c1', id))
        .map((id) => `${id ?? 'any'}=${actions.installedVersion('c1', id)}`)
        .join();

    return (
      <>
        <span data-testid='installing'>{installing()}</span>
        <span data-testid='installed'>{installed()}</span>
      </>
    );
  };

  const { client, container } = queryTest.mount(() => (
    <WithRunningInstances>
      <ContentContextProvider
        instanceId={instanceId()}
        providerId={provider()}
        filters={filters()}
        filtersLock={undefined}
      >
        <Probe />
      </ContentContextProvider>
    </WithRunningInstances>
  ));

  await waitUntil(() => expect(client.isFetching()).toBe(0));

  const text = (name: string) =>
    container.querySelector(`[data-testid="${name}"]`)!.textContent;

  return {
    actions,
    client,
    installing: () => text('installing'),
    installed: () => text('installed'),
    set: {
      instanceId: setInstanceId,
      provider: setProvider,
      filters: setFilters,
    },
  };
};

const sentData = async (index = 0) => {
  await waitUntil(() =>
    expect(commands.installContent.mock.calls.length).toBeGreaterThan(index),
  );

  return commands.installContent.mock.calls[index]![0] as {
    type: string;
    data: Record<string, unknown>;
  };
};

const expectNothingSent = async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(commands.installContent).not.toHaveBeenCalled();
};

describe('ContentContextProvider', () => {
  it('should_show_an_install_only_for_its_instance_when_another_one_exists', async () => {
    const view = await mount();

    view.actions.installContent(item('mod'), 'a');
    await waitUntil(() => expect(view.installing()).toBe('any,a'));

    await installs.answer(0, undefined);
    await waitUntil(() => expect(view.installing()).toBe(''));
    queryTest.expectNothingLeaked();
  });

  it('should_keep_showing_an_install_when_the_same_content_ends_in_another_instance', async () => {
    const view = await mount();

    view.actions.installContent(item('mod'), 'a');
    flush();
    view.actions.installContent(item('mod'), 'b');
    await waitUntil(() => expect(view.installing()).toBe('any,a,b'));

    await installs.answer(0, undefined);
    await waitUntil(() => expect(view.installing()).toBe('any,b'));

    await installs.answer(1, undefined);
    await waitUntil(() => expect(view.installing()).toBe(''));
  });

  it('should_show_a_modpack_install_everywhere_when_it_belongs_to_no_instance', async () => {
    const view = await mount({ instanceId: 'a' });

    view.actions.installContent(item('modpack'));
    await waitUntil(() => expect(view.installing()).toBe('any,a,b'));

    await installs.answer(0, undefined);
    await waitUntil(() => expect(view.installing()).toBe(''));
  });

  it('should_pin_the_install_to_the_instance_when_filters_say_otherwise', async () => {
    const view = await mount({
      instanceId: 'a',
      filters: { gameVersions: ['1.0'], loaders: ['forge'] },
    });

    view.actions.installContent(item('mod'), undefined, 'v7');

    expect(await sentData()).toEqual({
      type: 'atomic',
      data: {
        instanceId: 'a',
        gameVersion: '1.21.4',
        loader: 'fabric',
        contentId: 'c1',
        contentType: 'mod',
        contentName: 'Sodium',
        contentVersion: 'v7',
        providerId,
      },
    });
  });

  it('should_take_the_version_and_loader_from_the_filters_when_the_instance_is_not_listed', async () => {
    const view = await mount({
      filters: { gameVersions: ['1.0'], loaders: ['forge'] },
    });

    view.actions.installContent(item('mod'), 'gone');

    expect((await sentData()).data).toMatchObject({
      instanceId: 'gone',
      gameVersion: '1.0',
      loader: 'forge',
    });
  });

  it('should_install_into_the_given_instance_when_the_page_has_another', async () => {
    const view = await mount({ instanceId: 'a' });

    view.actions.installContent(item('mod'), 'b');

    expect((await sentData()).data).toMatchObject({
      instanceId: 'b',
      gameVersion: '1.20.1',
    });
  });

  it('should_send_a_modpack_without_an_instance_or_a_game_version', async () => {
    const view = await mount();

    view.actions.installContent(item('modpack'), undefined, 'v7');

    expect(await sentData()).toEqual({
      type: 'modpack',
      data: { contentId: 'c1', contentVersion: 'v7', providerId },
    });
  });

  it.each<[string, Options, string | undefined, boolean]>([
    ['provider', { instanceId: 'a', providerId: null }, undefined, false],
    ['instance', { filters: { gameVersions: ['1.0'] } }, undefined, true],
    ['game_version', {}, 'gone', true],
  ])(
    'should_install_nothing_and_say_so_when_there_is_no_%s',
    async (_, options, instanceId, blamesInstance) => {
      const view = await mount(options);

      view.actions.installContent(item('mod'), instanceId);

      await expectNothingSent();
      expect(logError).toHaveBeenCalledTimes(1);
      expect(showToast).toHaveBeenCalledTimes(1);
      expect(Boolean(showToast.mock.calls[0]![0].description)).toBe(
        blamesInstance,
      );
    },
  );

  it('should_use_the_current_page_when_it_changes_after_mounting', async () => {
    commands.listContents.mockResolvedValue({
      a: { 'mods/c1.jar': installedFile('v1') },
      b: {},
    });
    const view = await mount({ providerId: null });

    expect(view.installed()).toBe('');

    view.set.provider(providerId);
    view.set.instanceId('a');
    flush();
    await waitUntil(() => expect(view.installed()).toBe('a=v1'));

    view.actions.installContent(item('mod'));
    expect((await sentData(0)).data).toMatchObject({ instanceId: 'a' });

    view.set.instanceId(undefined);
    view.set.filters({ gameVersions: ['1.0'] });
    flush();
    view.actions.installContent(item('mod'), 'gone');
    expect((await sentData(1)).data).toMatchObject({ gameVersion: '1.0' });
  });

  it('should_show_the_installed_version_when_an_install_ends', async () => {
    const view = await mount({ instanceId: 'a' });

    view.actions.installContent(item('mod'));
    commands.listContents.mockResolvedValue({
      a: { 'mods/c1.jar': installedFile('v2') },
      b: {},
    });
    await installs.answer(0, undefined);

    await waitUntil(() => expect(view.installed()).toBe('a=v2'));
  });

  it('should_read_only_the_instance_the_page_is_for', async () => {
    await mount({ instanceId: 'a' });

    await waitUntil(() => expect(commands.listContents).toHaveBeenCalled());
    expect(commands.listContents.mock.calls).toEqual([[['a']]]);
  });

  it('should_keep_showing_an_install_until_the_contents_are_read_again', async () => {
    const view = await mount({ instanceId: 'a' });
    const reads: (() => void)[] = [];

    commands.listContents.mockImplementation(
      () =>
        new Promise((resolve) => {
          reads.push(() =>
            resolve({ a: { 'mods/c1.jar': installedFile('v2') } }),
          );
        }),
    );

    view.actions.installContent(item('mod'));
    await installs.answer(0, undefined);
    await waitUntil(() => expect(reads).toHaveLength(1));

    expect(view.installing()).toBe('any,a');

    // An event of the backend asks for the contents again and cancels the first read.
    void view.client.invalidateQueries({ queryKey: ['content', 'instance'] });
    await waitUntil(() => expect(reads).toHaveLength(2));
    reads[0]!();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(view.installing()).toBe('any,a');

    reads[1]!();
    await waitUntil(() => expect(view.installed()).toBe('a=v2'));
    expect(view.installing()).toBe('');
  });

  it('should_stop_showing_an_install_and_report_it_when_it_fails', async () => {
    const view = await mount();

    view.actions.installContent(item('mod'), 'a');
    await waitUntil(() => expect(view.installing()).toBe('any,a'));
    await installs.fail(0);

    await waitUntil(() => expect(view.installing()).toBe(''));
    expect(showError).toHaveBeenCalledTimes(1);
    queryTest.expectNothingLeaked();
  });
});
