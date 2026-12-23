import { createStore, flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ContentContextType, ContentFilters } from '@/features/content';
import type { ContentSearchResultDto } from '@/platform/bindings/instance';

import { deferredCalls, hasSkeleton, setupQueryTest } from '@/test/queryTest';
import { waitForText } from '@/test/waitUntil';

const searchContent = vi.hoisted(() =>
  vi.fn<() => Promise<ContentSearchResultDto>>(),
);

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  instanceCommands: { searchContent },
}));

vi.mock('@/features/settings', () => ({
  SettingsTab: { Plugins: 'plugins' },
  useSettingsSearchParams: () => ({ open: vi.fn() }),
}));

import { CONTENT_TYPES, ContentContext } from '@/features/content';

import type { ContentBrowserProps } from '../ContentBrowser';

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

  const setFilters = (filters: ContentFilters) => {
    setStore((draft) => {
      draft.filters = filters;
    });
  };

  const context = [
    store,
    {
      setFilters,
      createIsInstalled: () => () => false,
      createIsInstalling: () => () => false,
    },
  ] as unknown as ContentContextType;

  return {
    ...queryTest.mount(() => (
      <ContentContext value={context}>
        <ContentBrowser {...props} />
      </ContentContext>
    )),
    openPage: (number: number) => {
      setFilters({ ...store.filters, page: number });
      flush();
    },
  };
};

const pagination = (container: HTMLElement) =>
  container.querySelector('[aria-label="Content pagination"]');

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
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

    expect(container.textContent).toContain('No content providers');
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

    expect(container.textContent).not.toContain('error getting content');
    queryTest.expectNothingLeaked();
  });

  it('should_keep_the_pagination_when_a_page_failed_to_load', async () => {
    const { container, openPage } = mount({ providers: PROVIDERS });

    await searches.answer(0, page('First'));
    await waitForText(container, 'First');

    openPage(2);
    await searches.fail(1);
    await waitForText(container, 'error getting content');

    expect(pagination(container)).not.toBeNull();

    openPage(1);
    await searches.answer(2, page('First'));
    await waitForText(container, 'First');

    queryTest.expectNothingLeaked();
  });
});
