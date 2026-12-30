import {
  browserHistory,
  createRouter,
  useNavigate,
  type RouteSectionProps,
} from '@solidjs/router';
import { createStore, flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ContentContextType, ContentFilters } from '@/features/content';
import type { ContentSearchResultDto } from '@/platform/bindings/instance';

import { deferredCalls, setupQueryTest } from '@/test/queryTest';
import { waitForText, waitUntil } from '@/test/waitUntil';

const searchContent = vi.hoisted(() =>
  vi.fn<() => Promise<ContentSearchResultDto>>(),
);

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  instanceCommands: {
    searchContent,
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

vi.mock('@/features/settings', () => ({
  SettingsTab: { Plugins: 'plugins' },
  useSettingsSearchParams: () => ({ open: vi.fn() }),
}));

import { ContentContext } from '@/features/content';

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

const results = (name: string) =>
  ({
    page: '1',
    pageSize: '20',
    pageCount: '3',
    providerId: PROVIDER_ID,
    items: [{ id: name, name, contentType: 'mod', versions: [] }],
  }) as unknown as ContentSearchResultDto;

const CONTENT_HEIGHT = 1000;
const VIEW_HEIGHT = 100;

const mount = () => {
  window.history.replaceState(null, '', '/content');
  // The router reads the navigation entry, which the test environment does not provide.
  Object.defineProperty(performance, 'getEntriesByType', {
    configurable: true,
    value: () => [],
  });

  const [store, setStore] = createStore<{ filters: ContentFilters }>({
    filters: { providerId: PROVIDER_ID, contentType: 'mod', page: 1 },
  });
  const context = [
    store,
    {
      setFilters: (filters: ContentFilters) => {
        setStore((draft) => {
          draft.filters = filters;
        });
      },
      isInstalled: () => false,
      isInstalling: () => false,
    },
  ] as unknown as ContentContextType;

  let go: ReturnType<typeof useNavigate>;

  const Root = (props: RouteSectionProps) => {
    go = useNavigate();
    return <>{props.children}</>;
  };

  const Router = createRouter({
    history: browserHistory(),
    routes: [
      {
        path: '/content',
        component: () => (
          <ContentContext value={context}>
            <ContentBrowser providers={PROVIDERS} />
          </ContentContext>
        ),
      },
      { path: '/other', component: () => <p>other</p> },
    ],
  });

  const { container, client } = queryTest.mount(() => (
    <Router>{(props) => <Root {...props} />}</Router>
  ));

  // The scroller of the results, not the one of the filters beside it.
  const list = () =>
    container.querySelector<HTMLElement>('.isolate.overflow-y-auto');

  return {
    container,
    client,
    list: () => list()!,
    scroll: (top: number) => {
      list()!.scrollTop = top;
      list()!.dispatchEvent(new Event('scroll'));
    },
    open: async (path: string) => {
      void go(path);
      await waitUntil(() => {
        expect(window.location.pathname + window.location.search).toBe(path);
        expect(!!list()).toBe(path.startsWith('/content'));
      });
    },
    back: async () => {
      window.history.back();
      await waitUntil(() => expect(list()).toBeTruthy());
    },
    showPage: (page: number) => {
      setStore((draft) => {
        draft.filters = { ...draft.filters, page };
      });
      flush();
    },
  };
};

beforeEach(() => {
  // The test environment lays nothing out and scrolls nothing.
  const tops = new WeakMap<Element, number>();
  vi.spyOn(Element.prototype, 'scrollTop', 'get').mockImplementation(function (
    this: Element,
  ) {
    return tops.get(this) ?? 0;
  });
  vi.spyOn(Element.prototype, 'scrollTop', 'set').mockImplementation(function (
    this: Element,
    top: number,
  ) {
    tops.set(this, top);
  });
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(
    CONTENT_HEIGHT,
  );
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(
    VIEW_HEIGHT,
  );
});

afterEach(() => {
  window.history.replaceState(null, '', '/');
});

/** The catalog, scrolled down, left for another page. */
const leaveScrolled = async () => {
  const page = mount();
  await searches.answer(0, results('First'));
  await waitForText(page.container, 'First');
  page.scroll(400);
  await page.open('/other');

  return page;
};

describe('ContentBrowser scroll', () => {
  it('should return to the same place on Back', async () => {
    const page = await leaveScrolled();

    await page.back();

    await waitUntil(() => expect(page.list().scrollTop).toBe(400));
  });

  it('should return to the place once the results are asked for again', async () => {
    const page = await leaveScrolled();
    page.client.removeQueries();

    await page.back();
    expect(page.list().scrollTop).toBe(0);
    await searches.answer(1, results('Again'));

    await waitUntil(() => expect(page.list().scrollTop).toBe(400));
  });

  it('should not move a list the user has moved while it waited', async () => {
    const page = await leaveScrolled();
    page.client.removeQueries();

    await page.back();
    page.list().dispatchEvent(new Event('wheel'));
    await searches.answer(1, results('Again'));
    await waitForText(page.container, 'Again');

    expect(page.list().scrollTop).toBe(0);
  });

  it('should return to the place on Back between pages of results', async () => {
    const page = mount();
    await searches.answer(0, results('First'));
    await waitForText(page.container, 'First');
    page.scroll(400);

    // As the catalog writes a step: an entry of its own, over the same page.
    await page.open('/content?page=2');
    page.showPage(2);
    await searches.answer(1, results('Second'));
    await waitForText(page.container, 'Second');
    page.scroll(300);

    window.history.back();
    await waitUntil(() => expect(window.location.search).toBe(''));
    page.showPage(1);

    await waitForText(page.container, 'First');
    await waitUntil(() => expect(page.list().scrollTop).toBe(400));
  });

  it('should start at the top when the catalog is opened anew', async () => {
    const page = await leaveScrolled();

    await page.open('/content');
    await waitForText(page.container, 'First');

    expect(page.list().scrollTop).toBe(0);
  });

  it('should start at the top when the search changes', async () => {
    const page = mount();
    await searches.answer(0, results('First'));
    await waitForText(page.container, 'First');
    page.scroll(400);

    const input = page.container.querySelector('input')!;
    input.value = 'sodium';
    input.dispatchEvent(new InputEvent('input', { bubbles: true }));

    await waitUntil(() => expect(page.list().scrollTop).toBe(0));
  });

  it('should start at the top when another page of results is asked for', async () => {
    const page = mount();
    await searches.answer(0, results('First'));
    await waitForText(page.container, 'First');
    page.scroll(400);

    [...page.container.querySelectorAll('button')]
      .find((button) => button.textContent === '2')!
      .click();

    await waitUntil(() => expect(page.list().scrollTop).toBe(0));
  });
});
