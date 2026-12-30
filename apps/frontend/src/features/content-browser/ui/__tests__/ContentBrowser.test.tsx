import { createStore, flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ContentContextType, ContentFilters } from '@/features/content';
import type { ContentSearchResultDto } from '@/platform/bindings/instance';

import {
  deferredCalls,
  hasSkeleton,
  retryButton,
  setupQueryTest,
} from '@/test/queryTest';
import { waitForText } from '@/test/waitUntil';

const searchContent = vi.hoisted(() =>
  vi.fn<() => Promise<ContentSearchResultDto>>(),
);

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  instanceCommands: {
    searchContent,
    // A source that filters by nothing: the panel is not what these tests are about.
    getSearchCapabilities: async () => ({
      gameVersions: false,
      loaders: 'none',
      categoryGroups: [],
      categoriesUnavailable: false,
      environments: false,
      openSource: false,
      sorts: ['relevance'],
      totalCount: false,
    }),
  },
  minecraftCommands: {
    getMinecraftVersionManifest: async () => ({ versions: [] }),
  },
}));

// The browser is mounted with no router around it.
vi.mock('@solidjs/router', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useLocation: () => ({ pathname: '/' }),
  useBeforeLeave: () => {},
}));

vi.mock('@/features/settings', () => ({
  SettingsTab: { Plugins: 'plugins' },
  useSettingsSearchParams: () => ({ open: vi.fn() }),
}));

import { CONTENT_TYPES, ContentContext } from '@/features/content';

import type { ContentBrowserProps } from '../ContentBrowser';

import { SEARCH_QUERY_DEBOUNCE_DELAY } from '../../model/contentBrowserConstants';
import { ContentBrowser } from '../ContentBrowser';

const searches = deferredCalls(searchContent);
const queryTest = setupQueryTest();

const PROVIDER_ID = { pluginId: 'plugin', capabilityId: 'provider' };

const PROVIDERS = [
  {
    name: 'Provider',
    value: { pluginId: 'plugin', capability: { id: 'provider' } },
  },
] as ContentBrowserProps['providers'];

const page = (name: string) =>
  ({
    page: '1',
    pageSize: '20',
    pageCount: '3',
    providerId: PROVIDER_ID,
    items: [{ id: name, name, contentType: 'mod', versions: [] }],
  }) as unknown as ContentSearchResultDto;

const mount = (props: ContentBrowserProps) => {
  const [store, setStore] = createStore<{ filters: ContentFilters }>({
    filters: { providerId: PROVIDER_ID, contentType: 'mod', page: 1 },
  });

  const writes: [ContentFilters, unknown][] = [];

  const setFilters = (filters: ContentFilters, options?: unknown) => {
    writes.push([filters, options]);
    setStore((draft) => {
      draft.filters = filters;
    });
  };

  const context = [
    store,
    {
      setFilters,
      isInstalled: () => false,
      isInstalling: () => false,
    },
  ] as unknown as ContentContextType;

  return {
    ...queryTest.mount(() => (
      <ContentContext value={context}>
        <ContentBrowser {...props} />
      </ContentContext>
    )),
    writes,
    openPage: (number: number) => {
      setFilters({ ...store.filters, page: number });
      flush();
    },
  };
};

const pagination = (container: HTMLElement) =>
  container.querySelector('[aria-label="Content pagination"]');

afterEach(() => {
  vi.useRealTimers();
});

describe('ContentBrowser', () => {
  it('should_offer_every_content_type_when_the_types_are_given_as_undefined', () => {
    const { container } = mount({ providers: [], types: undefined });

    expect(container.querySelectorAll('[role=tab]')).toHaveLength(
      CONTENT_TYPES.length,
    );
  });

  it('should_wait_for_nothing_when_there_is_no_provider_to_search', () => {
    const { container } = mount({ providers: [] });

    expect(container.textContent).toContain('No content sources');
    expect(searches.count).toBe(0);
    queryTest.expectNothingLeaked();
  });

  it('should_keep_the_pagination_mounted_when_another_page_loads', async () => {
    const { container, openPage } = mount({ providers: PROVIDERS });

    expect(hasSkeleton(container)).toBe(true);
    await searches.answer(0, page('First'));
    await waitForText(container, 'First');

    const shown = pagination(container);
    expect(shown).not.toBeNull();

    openPage(2);

    expect(container.textContent).not.toContain('First');
    expect(hasSkeleton(container)).toBe(true);
    expect(pagination(container)).toBe(shown);

    await searches.answer(1, page('Second'));
    await waitForText(container, 'Second');

    expect(pagination(container)).toBe(shown);
    queryTest.expectNothingLeaked();
  });

  it('should_keep_the_items_while_a_refetch_runs_and_when_it_fails', async () => {
    const { container, client } = mount({ providers: PROVIDERS });

    await searches.answer(0, page('First'));
    await waitForText(container, 'First');

    const refetch = client.refetchQueries();
    await vi.waitFor(() => expect(searches.count).toBe(2));
    flush();

    expect(hasSkeleton(container)).toBe(false);
    expect(container.textContent).toContain('First');

    await searches.fail(1);
    await refetch;
    await waitForText(container, 'First');

    expect(container.textContent).not.toContain('Failed to load the content');
    queryTest.expectNothingLeaked();
  });

  const type = (container: HTMLElement, query: string) => {
    const input = container.querySelector('input') as HTMLInputElement;

    input.value = query;
    input.dispatchEvent(new InputEvent('input', { bubbles: true }));
    flush();

    return input;
  };

  const pastTheDebounce = () =>
    vi.advanceTimersByTimeAsync(SEARCH_QUERY_DEBOUNCE_DELAY);

  it('should_write_the_typed_query_over_the_history_entry', async () => {
    vi.useFakeTimers();
    const { container, writes } = mount({ providers: PROVIDERS });

    type(container, 'sodium');
    await pastTheDebounce();

    expect(writes).toEqual([
      [expect.objectContaining({ query: 'sodium' }), { replace: true }],
    ]);
  });

  it('should_send_the_typed_query_with_a_step_taken_before_it_is_written', async () => {
    const { container, writes } = mount({ providers: PROVIDERS });
    await searches.answer(0, page('First'));
    await waitForText(container, 'First');
    vi.useFakeTimers();

    type(container, 'sodium');
    const tab = [...container.querySelectorAll('[role=tab]')].find(
      (element) => element.getAttribute('aria-selected') !== 'true',
    ) as HTMLElement;
    tab.click();
    flush();
    await pastTheDebounce();

    expect(writes).toEqual([
      [expect.objectContaining({ query: 'sodium' }), undefined],
    ]);
  });

  it.each([
    ['sodium', { query: 'sodium', page: undefined }],
    // Typed and taken back: not a new search, so the chosen page stands.
    ['', { page: 2 }],
  ])(
    'should_resolve_a_page_step_taken_while_typing_%j',
    async (typed, expected) => {
      const { container, writes } = mount({ providers: PROVIDERS });
      await searches.answer(0, page('First'));
      await waitForText(container, 'First');
      vi.useFakeTimers();

      type(container, 'so');
      type(container, typed);
      const next = [
        ...(pagination(container)?.querySelectorAll('button') ?? []),
      ].find((button) => button.textContent === '2') as HTMLElement;
      next.click();
      flush();
      await pastTheDebounce();

      expect(writes).toHaveLength(1);
      expect(writes[0]?.[0]).toMatchObject(expected);
    },
  );

  it('should_drop_the_typed_query_when_the_history_moves', async () => {
    vi.useFakeTimers();
    const { container, writes } = mount({ providers: PROVIDERS });

    const input = type(container, 'sodium');
    window.dispatchEvent(new PopStateEvent('popstate'));
    flush();
    await pastTheDebounce();

    expect(writes).toEqual([]);
    expect(input.value).toBe('');
  });

  it('should_offer_a_retry_and_no_pages_to_wait_for_when_the_search_failed', async () => {
    const { container } = mount({ providers: PROVIDERS });

    await searches.fail(0);
    await waitForText(container, 'Failed to load the content');

    expect(hasSkeleton(container)).toBe(false);

    retryButton(container).click();
    await searches.answer(1, page('First'));
    await waitForText(container, 'First');

    queryTest.expectNothingLeaked();
  });

  it('should_keep_the_pagination_when_a_page_failed_to_load', async () => {
    const { container, openPage } = mount({ providers: PROVIDERS });

    await searches.answer(0, page('First'));
    await waitForText(container, 'First');

    openPage(2);
    await searches.fail(1);
    await waitForText(container, 'Failed to load the content');

    expect(pagination(container)).not.toBeNull();

    openPage(1);
    await searches.answer(2, page('First'));
    await waitForText(container, 'First');

    queryTest.expectNothingLeaked();
  });
});
