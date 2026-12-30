import {
  createRouter,
  memoryHistory,
  type RouteSectionProps,
  useLocation,
} from '@solidjs/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ContentContextActions } from '@/features/content';
import type { InstanceDto } from '@/platform/bindings/instance';

import { hasSkeleton, retryButton, setupQueryTest } from '@/test/queryTest';
import { waitForText, waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  list: vi.fn(),
  get: vi.fn(),
  listContents: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  instanceCommands: commands,
}));

import { useContentContext } from '@/features/content';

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

  const Probe = () => {
    const [context, actions] = useContentContext();
    const location = useLocation();

    setFilters = actions.setFilters!;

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
      </>
    );
  };

  const Router = createRouter({
    history: memoryHistory(path),
    routes: [
      {
        path: '/content',
        component: (props: RouteSectionProps) => (
          <ContentPageLayout {...props}>
            <Probe />
          </ContentPageLayout>
        ),
      },
    ],
  });

  const { client, container } = queryTest.mount(() => <Router />);

  return {
    client,
    container,
    setFilters: (...args: Parameters<typeof setFilters>) => setFilters(...args),
    filters: () => container.querySelector('output')?.textContent,
    search: () => container.querySelector('code')?.textContent,
  };
};

describe('ContentPageLayout', () => {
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
