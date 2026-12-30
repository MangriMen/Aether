import type { JSX } from '@solidjs/web';

import { flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ContentContextType } from '@/features/content';
import type {
  ContentItemDto,
  ContentVersionDto,
} from '@/platform/bindings/instance';

import {
  alert,
  deferredCalls,
  hasSkeleton,
  retryButton,
  setupQueryTest,
} from '@/test/queryTest';
import { waitForText, waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  getContent: vi.fn(),
  getContentVersion: vi.fn(),
  listContentVersion: vi.fn(),
}));

const route = vi.hoisted(() => ({
  params: {} as { contentId?: string; versionId?: string },
  onVersions: false,
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  instanceCommands: commands,
}));

vi.mock('@solidjs/router', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useParams: () => route.params,
  useMatch: () => () => route.onVersions || route.params.versionId,
  useNavigate: () => vi.fn(),
}));

import { ContentContext } from '@/features/content';

import { ContentItemPage } from '../ContentItemPage';
import { ContentVersionsTab } from '../ContentVersionsTab';

const items = deferredCalls<ContentItemDto>(commands.getContent);
const versions = deferredCalls<ContentVersionDto>(commands.getContentVersion);
const lists = deferredCalls<ContentVersionDto[]>(commands.listContentVersion);
const queryTest = setupQueryTest();

const item = (name: string) =>
  ({ id: 'c1', name, contentType: 'mod' }) as ContentItemDto;

const version = (id: string, name = id) =>
  ({
    id,
    contentId: 'c1',
    name,
    versionNumber: id,
    versionType: 'release',
    downloads: '1',
    datePublished: '2026-01-01T00:00:00Z',
    gameVersions: [],
    loaders: [],
    dependencies: [],
    files: [],
  }) as unknown as ContentVersionDto;

const mount = (ui: () => JSX.Element) => {
  const context = [
    {
      instanceId: 'i1',
      providerId: { pluginId: 'plugin', capabilityId: 'provider' },
    },
    {
      isInstalled: () => false,
      isInstalling: () => false,
      installedVersion: () => undefined,
    },
  ] as unknown as ContentContextType;

  return queryTest.mount(() => (
    <ContentContext value={context}>{ui()}</ContentContext>
  ));
};

const itemWithFacts = (name: string) =>
  ({
    ...item(name),
    downloads: '1000',
    loaders: ['fabric'],
    links: { source: 'https://example.com/source' },
  }) as unknown as ContentItemDto;

beforeEach(() => {
  route.params = { contentId: 'c1' };
  route.onVersions = false;
});

describe('ContentItemPage', () => {
  it('should_show_the_tabs_before_the_item_and_keep_it_when_a_refresh_failed', async () => {
    const { client, container } = mount(() => <ContentItemPage />);

    expect(container.querySelector('[role="tablist"]')).not.toBeNull();

    await items.answer(0, item('First'));
    await waitForText(container, 'First');

    void client.refetchQueries();
    await items.fail(1);
    await waitUntil(() => expect(client.isFetching()).toBe(0));

    expect(container.textContent).toContain('First');
    expect(alert(container)).toBeNull();
    queryTest.expectNothingLeaked();
  });

  it('should_offer_a_retry_when_the_item_failed_to_load', async () => {
    const { container } = mount(() => <ContentItemPage />);

    await items.fail(0);
    await waitUntil(() => expect(alert(container)).not.toBeNull());
    expect(container.querySelector('[role="tablist"]')).toBeNull();

    retryButton(container).click();
    await items.answer(1, item('First'));

    await waitForText(container, 'First');
    expect(alert(container)).toBeNull();
    queryTest.expectNothingLeaked();
  });

  it('should_ask_for_the_open_version_without_waiting_for_the_item', async () => {
    route.params = { contentId: 'c1', versionId: 'v1' };

    const { container } = mount(() => <ContentItemPage />);

    await versions.answer(0, version('v1', 'Version one'));
    await waitForText(container, 'Version one');

    expect(items.count).toBe(1);
    queryTest.expectNothingLeaked();
  });

  it('should_list_the_facts_beside_the_description', async () => {
    const { container } = mount(() => <ContentItemPage />);

    await items.answer(0, itemWithFacts('First'));
    await waitForText(container, 'Fabric');

    expect(container.querySelector('aside')?.textContent).toContain(
      'Source code',
    );
    expect(container.textContent).not.toContain('Support the author');
    expect(container.textContent).not.toContain('Data Pack');
  });

  it('should_list_data_pack_beside_the_loaders_of_a_project_that_is_one_too', async () => {
    const { container } = mount(() => <ContentItemPage />);

    await items.answer(0, { ...itemWithFacts('First'), alsoDatapack: true });
    await waitForText(container, 'Data Pack');

    expect(container.querySelector('aside')?.textContent).toContain('Fabric');
  });

  it('should_offer_the_secure_donation_pages_by_the_names_of_their_sites', async () => {
    const { container } = mount(() => <ContentItemPage />);

    await items.answer(0, {
      ...item('First'),
      links: {
        donations: [
          { platform: 'ko-fi', url: 'https://example.com/kofi' },
          { platform: 'constructor', url: 'https://example.com/own' },
          { platform: 'paypal', url: 'http://example.com/plain' },
        ],
      },
    });
    await waitForText(container, 'Support the author');

    const links = [...container.querySelectorAll('aside a')];

    expect(links.map((link) => link.textContent)).toEqual(['Ko-fi', 'Other']);
  });

  it.each([
    ['the versions tab', undefined],
    ['the screen of a version', 'v1'],
  ])('should_leave_the_facts_out_of_%s', async (_, versionId) => {
    route.params = { contentId: 'c1', versionId };
    route.onVersions = true;

    const { container } = mount(() => <ContentItemPage />);

    await items.answer(0, itemWithFacts('First'));
    await waitForText(container, 'First');

    expect(container.querySelector('aside')).toBeNull();
  });

  it('should_draw_no_facts_for_a_source_without_them', async () => {
    const { container } = mount(() => <ContentItemPage />);

    await items.answer(0, item('First'));
    await waitForText(container, 'No description');

    expect(container.querySelector('aside')).toBeNull();
    expect(container.querySelector('dt')).toBeNull();
    queryTest.expectNothingLeaked();
  });

  const installButtons = (container: HTMLElement) =>
    [...container.querySelectorAll('button')].filter((button) =>
      button.textContent?.includes('Install'),
    );

  it('should_offer_one_install_on_the_screen_of_a_version', async () => {
    route.params = { contentId: 'c1', versionId: 'v1' };

    const { container } = mount(() => <ContentItemPage />);

    await items.answer(0, item('First'));
    await versions.answer(0, version('v1', 'Version one'));
    await waitForText(container, 'Version one');

    expect(
      installButtons(container).map((button) => [
        button.textContent?.trim(),
        button.getAttribute('aria-label'),
      ]),
    ).toEqual([['Install', 'Install, v1']]);
  });

  it('should_offer_the_install_of_the_project_when_the_version_failed_to_load', async () => {
    route.params = { contentId: 'c1', versionId: 'v1' };

    const { container } = mount(() => <ContentItemPage />);

    await items.answer(0, item('First'));
    await waitForText(container, 'First');
    expect(installButtons(container)).toEqual([]);

    await versions.fail(0);
    await waitUntil(() => expect(installButtons(container)).toHaveLength(1));

    // The one in the header: the screen of the version has only its retry.
    expect(installButtons(container)[0]!.getAttribute('aria-label')).toBeNull();
  });
});

describe('ContentVersionsTab', () => {
  it('should_keep_the_versions_shown_when_they_are_fetched_again', async () => {
    const { client, container } = mount(() => (
      <ContentVersionsTab item={item('First')} />
    ));

    expect(hasSkeleton(container)).toBe(true);
    await lists.answer(0, [version('v1', 'Version one')]);
    await waitForText(container, 'Version one');

    void client.refetchQueries();
    await waitUntil(() => expect(lists.count).toBe(2));
    flush();

    expect(hasSkeleton(container)).toBe(false);
    expect(container.textContent).toContain('Version one');
    queryTest.expectNothingLeaked();
  });

  it('should_show_every_game_version_and_platform_of_a_version', async () => {
    const { container } = mount(() => (
      <ContentVersionsTab item={item('First')} />
    ));

    await lists.answer(0, [
      {
        ...version('v1', 'Version one'),
        gameVersions: ['1.20.1', '1.21'],
        loaders: ['fabric', 'quilt'],
      },
    ]);
    await waitForText(container, 'Version one');

    // Each in an element of its own, not run together as one text.
    const texts = [...container.querySelectorAll('td *')].map(
      (element) => element.textContent,
    );

    expect(texts).toEqual(
      expect.arrayContaining(['1.20.1', '1.21', 'Fabric', 'Quilt']),
    );
  });

  it('should_offer_a_retry_when_the_versions_failed_to_load', async () => {
    const { container } = mount(() => (
      <ContentVersionsTab item={item('First')} />
    ));

    await lists.fail(0);
    await waitUntil(() => expect(alert(container)).not.toBeNull());

    retryButton(container).click();
    await lists.answer(1, [version('v1', 'Version one')]);

    await waitForText(container, 'Version one');
    queryTest.expectNothingLeaked();
  });

  it('should_offer_a_retry_when_the_open_version_failed_to_load', async () => {
    route.params = { contentId: 'c1', versionId: 'v1' };

    const { container } = mount(() => <ContentVersionsTab item={undefined} />);

    await versions.fail(0);
    await waitUntil(() => expect(alert(container)).not.toBeNull());

    retryButton(container).click();
    await versions.answer(1, version('v1', 'Version one'));

    await waitForText(container, 'Version one');
    expect(alert(container)).toBeNull();
    queryTest.expectNothingLeaked();
  });

  it('should_keep_the_open_version_when_a_refresh_of_it_failed', async () => {
    route.params = { contentId: 'c1', versionId: 'v1' };

    const { client, container } = mount(() => (
      <ContentVersionsTab item={undefined} />
    ));

    await versions.answer(0, version('v1', 'Version one'));
    await waitForText(container, 'Version one');

    void client.refetchQueries();
    await versions.fail(1);
    await waitUntil(() => expect(client.isFetching()).toBe(0));

    expect(container.textContent).toContain('Version one');
    queryTest.expectNothingLeaked();
  });

  it('should_say_so_when_the_provider_does_not_show_single_versions', async () => {
    route.params = { contentId: 'c1', versionId: 'v1' };

    const { container } = mount(() => <ContentVersionsTab item={undefined} />);

    await versions.fail(0, {
      type: 'instance',
      payload: { code: 'UNSUPPORTED_OPERATION' },
    });

    await waitForText(container, 'does not offer a page for a version');
    expect(container.textContent).not.toContain('Failed to load');
    queryTest.expectNothingLeaked();
  });
});
