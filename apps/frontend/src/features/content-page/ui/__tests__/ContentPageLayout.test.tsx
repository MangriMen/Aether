import {
  createRouter,
  memoryHistory,
  type RouteSectionProps,
  useLocation,
  useNavigate,
} from '@solidjs/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ContentContextActions } from '@/features/content';
import type { InstanceDto } from '@/platform/bindings/instance';

import { hasSkeleton, retryButton, setupQueryTest } from '@/test/queryTest';
import { waitForText, waitUntil } from '@/test/waitUntil';
import { WithRunningInstances } from '@/test/WithRunningInstances';

const commands = vi.hoisted(() => ({
  list: vi.fn(),
  get: vi.fn(),
  listContents: vi.fn(),
  listContentProviders: vi.fn(),
  searchContent: vi.fn(),
  getSearchCapabilities: vi.fn(),
  remove: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  instanceCommands: commands,
}));

import {
  createContentCatalogHref,
  createContentPageHref,
  useContentContext,
  useContentHrefParams,
} from '@/features/content';
import { ContentBrowserWrapper } from '@/features/content-browser';
import { useInstances, useRemoveInstance } from '@/features/instance';

import { ContentPageLayout } from '../ContentPageLayout';

const queryTest = setupQueryTest();

const instance = (gameVersion: string, loader: string) =>
  ({
    id: 'i1',
    name: 'Survival',
    gameVersion,
    loader,
    timePlayed: '0',
  }) as unknown as InstanceDto;

beforeEach(() => {
  commands.listContents.mockResolvedValue({});
});

const mount = (path: string) => {
  let setFilters!: NonNullable<ContentContextActions['setFilters']>;
  let navigate!: ReturnType<typeof useNavigate>;
  let hrefParams!: ReturnType<typeof useContentHrefParams>;

  const Probe = () => {
    const [context, actions] = useContentContext();
    const location = useLocation();

    setFilters = actions.setFilters!;
    navigate = useNavigate();
    hrefParams = useContentHrefParams();

    const locks = () => {
      const lock = context.filtersLock;

      return lock && `${lock.gameVersion?.isLocked},${lock.loader?.isLocked}`;
    };

    return (
      <>
        <output>
          {[
            ...(context.filters?.gameVersions ?? []),
            ...(context.filters?.loaders ?? []),
            context.filters?.query,
          ].join()}
        </output>
        <code>{location.search}</code>
        <em>{locks()}</em>
      </>
    );
  };

  const page = (props: RouteSectionProps) => (
    <ContentPageLayout {...props}>
      <Probe />
    </ContentPageLayout>
  );

  const Router = createRouter({
    history: memoryHistory(path),
    routes: [
      { path: '/content', component: page },
      { path: '/content/:contentId', component: page },
    ],
  });

  const { client, container } = queryTest.mount(() => (
    <WithRunningInstances>
      <Router />
    </WithRunningInstances>
  ));

  return {
    client,
    container,
    setFilters: (...args: Parameters<typeof setFilters>) => setFilters(...args),
    filters: () => container.querySelector('output')?.textContent,
    search: () => container.querySelector('code')?.textContent,
    locks: () => container.querySelector('em')?.textContent,
    open: (href: string) => {
      navigate(href);
    },
    back: () => {
      navigate(-1);
    },
    hrefParams: () => hrefParams(),
  };
};

describe('ContentPageLayout', () => {
  it('should_choose_a_provider_in_the_general_catalog_opened_from_the_one_of_an_instance', async () => {
    commands.list.mockResolvedValue([instance('1.20.1', 'forge')]);
    commands.listContentProviders.mockResolvedValue([
      { pluginId: 'plugin', capability: { id: 'mods', name: 'Mods' } },
    ]);
    commands.getSearchCapabilities.mockResolvedValue(null);
    commands.searchContent.mockResolvedValue({
      items: [],
      page: '1',
      pageSize: '20',
      pageCount: '0',
      totalCount: 0,
    });
    let navigate!: ReturnType<typeof useNavigate>;
    let address!: () => string;

    const page = (props: RouteSectionProps) => {
      navigate = useNavigate();
      const location = useLocation();
      address = () => location.search;

      return (
        <ContentPageLayout {...props}>
          <ContentBrowserWrapper {...props} />
        </ContentPageLayout>
      );
    };

    const Router = createRouter({
      history: memoryHistory('/content?instance=i1'),
      routes: [{ path: '/content', component: page }],
    });
    queryTest.mount(() => (
      <WithRunningInstances>
        <Router />
      </WithRunningInstances>
    ));
    await waitUntil(() =>
      expect(commands.searchContent).toHaveBeenCalledOnce(),
    );
    commands.searchContent.mockClear();

    navigate('/content');

    await waitUntil(() =>
      expect(commands.searchContent).toHaveBeenLastCalledWith(
        expect.objectContaining({
          providerId: { pluginId: 'plugin', capabilityId: 'mods' },
          contentType: 'modpack',
        }),
      ),
    );
    expect(address()).toBe('?plugin=plugin&capability=mods');
  });

  it('should_filter_by_the_version_and_loader_of_the_instance_when_they_changed_after_a_search', async () => {
    commands.list.mockResolvedValue([instance('1.20.1', 'forge')]);

    const page = mount('/content?instance=i1');
    await waitUntil(() => expect(page.filters()).toBe('1.20.1,forge,'));

    // The browser sends back all the filters it reads, with the changed one among them.
    page.setFilters({
      gameVersions: ['1.20.1'],
      loaders: ['forge'],
      query: 'map',
    });
    await waitUntil(() => expect(page.filters()).toBe('1.20.1,forge,map'));
    expect(page.search()).toBe('?instance=i1&query=map');

    commands.list.mockResolvedValue([instance('1.21.4', 'fabric')]);
    void page.client.invalidateQueries();

    await waitUntil(() => expect(page.filters()).toBe('1.21.4,fabric,map'));
  });

  it('should_keep_the_locked_version_and_loader_whatever_the_url_says', async () => {
    commands.list.mockResolvedValue([instance('1.20.1', 'forge')]);

    const page = mount(
      '/content?instance=i1&gameVersions=1.16.5&loaders=fabric',
    );

    await waitUntil(() => expect(page.filters()).toBe('1.20.1,forge,'));
  });

  it('should_keep_both_locks_off_with_any_version_and_loader_after_a_reload', async () => {
    commands.list.mockResolvedValue([instance('1.20.1', 'forge')]);

    const page = mount(
      '/content?instance=i1&unlockedGameVersion=true&unlockedLoader=true',
    );
    await waitUntil(() => expect(page.locks()).toBe('false,false'));
    // Nothing picked is "any", not the version and loader of the instance.
    expect(page.filters()).toBe('');

    page.setFilters({
      unlockedGameVersion: true,
      unlockedLoader: true,
      query: 'map',
    });

    await waitUntil(() => expect(page.filters()).toBe('map'));
    expect(page.locks()).toBe('false,false');
  });

  it('should_take_off_only_the_lock_the_url_names', async () => {
    commands.list.mockResolvedValue([instance('1.20.1', 'forge')]);

    const page = mount(
      '/content?instance=i1&unlockedLoader=true&loaders=fabric&gameVersions=1.16.5',
    );
    await waitUntil(() => expect(page.filters()).toBe('1.20.1,fabric,'));
    expect(page.locks()).toBe('true,false');

    page.setFilters({
      gameVersions: ['1.20.1'],
      loaders: ['quilt'],
      unlockedLoader: true,
    });

    await waitUntil(() => expect(page.filters()).toBe('1.20.1,quilt,'));
    // The version of the locked group is not written.
    expect(Object.fromEntries(new URLSearchParams(page.search()!))).toEqual({
      instance: 'i1',
      loaders: 'quilt',
      unlockedLoader: 'true',
    });
  });

  it('should_bring_the_unlocked_picks_back_from_the_page_of_a_project', async () => {
    commands.list.mockResolvedValue([instance('1.20.1', 'forge')]);

    const path =
      '/content?instance=i1&gameVersions=1.16.5&unlockedGameVersion=true';
    const page = mount(path);
    await waitUntil(() => expect(page.filters()).toBe('1.16.5,forge,'));

    page.open(createContentPageHref('c1', page.hrefParams()));
    await waitUntil(() => expect(page.search()).toContain('instance=i1&'));
    expect(page.filters()).toBe('1.16.5,forge,');
    expect(page.locks()).toBe('false,true');

    page.back();
    await waitUntil(() => expect(page.search()).toBe(path.slice(8)));
    expect(page.filters()).toBe('1.16.5,forge,');
    expect(page.locks()).toBe('false,true');
  });

  it('should_lock_again_in_the_catalog_of_another_instance', async () => {
    commands.list.mockResolvedValue([
      instance('1.20.1', 'forge'),
      { ...instance('1.21.4', 'fabric'), id: 'i2' },
    ]);

    const page = mount(
      '/content?instance=i1&unlockedGameVersion=true&unlockedLoader=true',
    );
    await waitUntil(() => expect(page.locks()).toBe('false,false'));

    page.open(createContentCatalogHref('i2'));

    await waitUntil(() => expect(page.filters()).toBe('1.21.4,fabric,'));
    expect(page.locks()).toBe('true,true');
  });

  it('should_stay_locked_under_a_flag_it_does_not_know', async () => {
    commands.list.mockResolvedValue([instance('1.20.1', 'forge')]);

    const page = mount(
      '/content?instance=i1&gameVersions=1.16.5&unlockedGameVersion=yes&unlockedLoader=true&unlockedLoader=true',
    );

    await waitUntil(() => expect(page.filters()).toBe('1.20.1,forge,'));
    expect(page.locks()).toBe('true,true');
  });

  it('should_say_the_instance_is_not_found_instead_of_loading_forever', async () => {
    commands.list.mockResolvedValue([]);
    commands.get.mockRejectedValue({
      type: 'instance',
      payload: { code: 'NOT_FOUND' },
    });

    const page = mount('/content?instance=i1');

    await waitForText(page.container, 'not found');
    expect(hasSkeleton(page.container)).toBe(false);
    expect(page.container.querySelector('button')).toBeNull();
  });

  it('should_go_back_past_the_catalog_of_a_removed_instance_when_it_was_removed_elsewhere', async () => {
    // The router reads the navigation entry, which the test environment does not provide.
    Object.defineProperty(performance, 'getEntriesByType', {
      configurable: true,
      value: () => [],
    });
    window.history.replaceState(null, '', '/');
    commands.list.mockResolvedValue([
      { ...instance('1.20.1', 'forge'), id: 'gone' },
    ]);
    commands.remove.mockResolvedValue(null);
    let navigate!: ReturnType<typeof useNavigate>;
    let remove!: ReturnType<typeof useRemoveInstance>;

    const Probe = () => {
      navigate = useNavigate();
      remove = useRemoveInstance();
      // The sidebar keeps the list read on every screen.
      useInstances();

      return null;
    };

    const Router = createRouter({
      routes: [
        { path: '/' },
        { path: '/content', component: ContentPageLayout },
      ],
    });
    const { container } = queryTest.mount(() => (
      <WithRunningInstances>
        <Router>
          {(props) => (
            <>
              <Probe />
              {props.children}
            </>
          )}
        </Router>
      </WithRunningInstances>
    ));
    const address = () => window.location.pathname + window.location.search;

    navigate('/content');
    await waitUntil(() => expect(address()).toBe('/content'));
    navigate('/content?instance=gone');
    await waitForText(container, 'Survival');
    // Another catalog, in the same layout.
    navigate('/content?query=map');
    await waitUntil(() => expect(address()).toBe('/content?query=map'));

    commands.list.mockResolvedValue([]);
    commands.get.mockRejectedValue({
      type: 'instance',
      payload: { code: 'NOT_FOUND' },
    });
    void remove.mutate('gone');
    await waitUntil(() => expect(remove.isSuccess).toBe(true));

    window.history.back();

    await waitUntil(() => expect(address()).toBe('/content'));
    expect(container.textContent).not.toContain('not found');
  });

  it('should_offer_a_retry_when_the_instance_fails_to_load', async () => {
    commands.list.mockResolvedValue([]);
    commands.get.mockRejectedValue(new Error('failed'));

    const page = mount('/content?instance=i1');
    await waitForText(page.container, 'Retry');

    commands.get.mockResolvedValue(instance('1.20.1', 'forge'));
    retryButton(page.container).click();

    await waitForText(page.container, 'Survival');
    expect(page.container.querySelector('[role="alert"]')).toBeNull();
  });

  it('should_keep_the_version_and_loader_of_the_url_when_there_is_no_instance', async () => {
    commands.list.mockResolvedValue([]);

    const page = mount('/content?gameVersions=1.20.1&loaders=forge');
    await waitUntil(() => expect(page.filters()).toBe('1.20.1,forge,'));

    page.setFilters({
      gameVersions: ['1.20.1'],
      loaders: ['forge'],
      query: 'map',
    });

    await waitUntil(() => expect(page.filters()).toBe('1.20.1,forge,map'));
  });
});
