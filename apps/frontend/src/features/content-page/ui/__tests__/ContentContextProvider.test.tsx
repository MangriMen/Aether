import { flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ContentContextActions, ContentItem } from '@/features/content';
import type { InstanceDto } from '@/platform/bindings/instance';

import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  list: vi.fn(),
  listContents: vi.fn(),
  installContent: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  instanceCommands: commands,
}));

vi.mock('@/features/settings', () => ({
  SettingsTab: {},
  useSettingsSearchParams: () => ({ open: vi.fn() }),
}));

import { useContentContext } from '@/features/content';

import { ContentContextProvider } from '../ContentContextProvider';

const installs = deferredCalls<void>(commands.installContent);
const queryTest = setupQueryTest();

const instance = (id: string) =>
  ({
    id,
    name: id,
    gameVersion: '1.21.4',
    loader: 'fabric',
    timePlayed: '0',
  }) as unknown as InstanceDto;

const item = (contentType: ContentItem['contentType']) => ({
  id: 'c1',
  contentType,
});

beforeEach(() => {
  commands.list.mockResolvedValue([instance('a'), instance('b')]);
  commands.listContents.mockResolvedValue({});
});

/** Shows which of the asked places install `c1`: each instance and a page without one. */
const mount = async (instanceId?: string) => {
  let actions!: ContentContextActions;

  const Probe = () => {
    actions = useContentContext()[1];

    const places = [undefined, 'a', 'b'].map((id) => ({
      name: id ?? 'any',
      isInstalling: actions.createIsInstalling(
        () => 'c1',
        () => id,
      ),
    }));

    return (
      <>
        {places
          .filter((place) => place.isInstalling())
          .map((place) => place.name)
          .join()}
      </>
    );
  };

  const { client, container } = queryTest.mount(() => (
    <ContentContextProvider
      instanceId={instanceId}
      providerId={{ pluginId: 'plugin', capabilityId: 'provider' }}
      filters={undefined}
      filtersLock={undefined}
    >
      <Probe />
    </ContentContextProvider>
  ));

  await waitUntil(() => expect(client.isFetching()).toBe(0));

  return { actions, container };
};

describe('ContentContextProvider', () => {
  it('should_show_an_install_only_for_its_instance_when_another_one_exists', async () => {
    const { actions, container } = await mount();

    void actions.installContent(item('mod'), 'a');
    await waitUntil(() => expect(container.textContent).toBe('any,a'));

    await installs.answer(0, undefined);
    await waitUntil(() => expect(container.textContent).toBe(''));
    queryTest.expectNothingLeaked();
  });

  it('should_keep_showing_an_install_when_the_same_content_ends_in_another_instance', async () => {
    const { actions, container } = await mount();

    void actions.installContent(item('mod'), 'a');
    flush();
    void actions.installContent(item('mod'), 'b');
    await waitUntil(() => expect(container.textContent).toBe('any,a,b'));

    await installs.answer(0, undefined);
    await waitUntil(() => expect(container.textContent).toBe('any,b'));

    await installs.answer(1, undefined);
    await waitUntil(() => expect(container.textContent).toBe(''));
  });

  it('should_show_a_modpack_install_everywhere_when_it_belongs_to_no_instance', async () => {
    const { actions, container } = await mount('a');

    void actions.installContent(item('modpack'));
    await waitUntil(() => expect(container.textContent).toBe('any,a,b'));

    await installs.answer(0, undefined);
    await waitUntil(() => expect(container.textContent).toBe(''));
  });
});
