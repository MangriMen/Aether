import { createStore, flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  ContentContextType,
  ContentFilters,
  ContentFiltersLock,
  ContentSearchCapabilities,
} from '@/features/content';
import type {
  ContentSearchParamsDto,
  ContentSearchResultDto,
} from '@/platform/bindings/instance';

import { button } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';
import { waitForText, waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  searchContent:
    vi.fn<
      (params: ContentSearchParamsDto) => Promise<ContentSearchResultDto>
    >(),
  getSearchCapabilities: vi.fn<() => Promise<ContentSearchCapabilities>>(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  instanceCommands: commands,
  minecraftCommands: {
    getMinecraftVersionManifest: async () => ({
      versions: [
        { id: '1.21.1', type: 'release' },
        { id: '25w01a', type: 'snapshot' },
        { id: '1.20.1', type: 'release' },
      ],
    }),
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

import { ContentContext } from '@/features/content';

import type { ContentBrowserProps } from '../ContentBrowser';

import { ContentBrowser } from '../ContentBrowser';

const queryTest = setupQueryTest();

const PROVIDER_ID = { pluginId: 'plugin', capabilityId: 'provider' };

const PROVIDERS = [
  {
    name: 'Provider',
    value: { pluginId: 'plugin', capability: { id: 'provider' } },
  },
] as ContentBrowserProps['providers'];

const capabilities = (
  overrides?: Partial<ContentSearchCapabilities>,
): ContentSearchCapabilities => ({
  gameVersions: true,
  loaders: 'several',
  categoryGroups: [
    {
      id: 'categories',
      categories: [{ id: 'magic' }, { id: 'odd', name: 'Od\u202Ed\u0007ity' }],
    },
  ],
  categoriesUnavailable: false,
  environments: true,
  openSource: true,
  sorts: ['relevance', 'downloads'],
  totalCount: true,
  ...overrides,
});

const RESULT = {
  page: '1',
  pageSize: '20',
  pageCount: '1',
  totalCount: 1234,
  providerId: PROVIDER_ID,
  items: [{ id: 'a', name: 'Found', contentType: 'mod', versions: [] }],
} as unknown as ContentSearchResultDto;

beforeEach(() => {
  localStorage.clear();
  commands.searchContent.mockReset().mockResolvedValue(RESULT);
  commands.getSearchCapabilities.mockReset().mockResolvedValue(capabilities());
});

const mount = (
  filters?: Partial<ContentFilters>,
  filtersLock?: ContentFiltersLock,
) => {
  const [store, setStore] = createStore<{ filters: ContentFilters }>({
    filters: { providerId: PROVIDER_ID, contentType: 'mod', ...filters },
  });

  const writes: ContentFilters[] = [];

  const context = [
    {
      get filters() {
        return store.filters;
      },
      filtersLock,
    },
    {
      setFilters: (next: ContentFilters) => {
        writes.push(next);
        setStore((draft) => {
          draft.filters = next;
        });
      },
      isInstalled: () => false,
      isInstalling: () => false,
    },
  ] as unknown as ContentContextType;

  const { container } = queryTest.mount(() => (
    <ContentContext value={context}>
      <ContentBrowser providers={PROVIDERS} />
    </ContentContext>
  ));

  return { container, writes };
};

const panel = (container: HTMLElement) => container.querySelector('aside')!;

const groupTitles = (container: HTMLElement) =>
  [...panel(container).querySelectorAll('h3 span:first-child')].map(
    (title) => title.textContent,
  );

const checkbox = (container: HTMLElement, label: string) =>
  [...panel(container).querySelectorAll('[dir=auto]')]
    .find((element) => element.textContent === label)
    ?.closest('[role=group]')
    ?.querySelector('input') ?? undefined;

const press = (element: HTMLElement | undefined) => {
  element!.click();
  flush();
};

const lastSearch = () => commands.searchContent.mock.lastCall![0];

describe('ContentBrowser filters', () => {
  it('should_offer_only_the_groups_the_source_can_filter_by', async () => {
    commands.getSearchCapabilities.mockResolvedValue(
      capabilities({ loaders: 'none', environments: false }),
    );

    const { container } = mount();

    await waitForText(container, 'Game version');

    expect(groupTitles(container)).toEqual([
      'Game version',
      'Category',
      'License',
    ]);
    await waitForText(container, 'Found: 1,234');
    // A name of a source is shown without what would turn or break the text.
    expect(checkbox(container, 'Od d ity')).toBeDefined();
    expect(panel(container).textContent).not.toContain('25w01a');
    queryTest.expectNothingLeaked();
  });

  it('should_offer_a_source_of_an_older_plugin_versions_and_one_loader', async () => {
    commands.getSearchCapabilities.mockResolvedValue(
      capabilities({
        loaders: 'one',
        categoryGroups: [],
        environments: false,
        openSource: false,
        sorts: ['relevance'],
        totalCount: false,
      }),
    );

    const { container, writes } = mount({ loaders: ['forge', 'fabric'] });

    await waitForText(container, 'Game version');

    expect(groupTitles(container)).toEqual(['Game version', 'Loader']);
    expect(container.querySelector('[aria-label="Sort by"]')).toBeNull();
    // Of two picks in the address one is left, and another replaces it.
    await waitUntil(() => writes.length === 1);
    expect(writes[0]?.loaders).toEqual(['fabric']);

    press(checkbox(container, 'Forge'));

    await waitUntil(() => lastSearch().loaders?.join() === 'forge');
    queryTest.expectNothingLeaked();
  });

  it('should_search_with_the_rest_when_the_categories_are_unavailable', async () => {
    commands.getSearchCapabilities.mockResolvedValue(
      capabilities({
        categoryGroups: [],
        categoriesUnavailable: true,
        environments: false,
      }),
    );
    const picked = {
      categories: [{ group: 'categories', id: 'magic' }],
      environments: ['client' as const],
    };

    const { container, writes } = mount(picked);

    await waitForText(container, 'Not all categories could be loaded');
    await waitForText(container, 'Found');

    expect(groupTitles(container)).toContain('Game version');
    expect(lastSearch().categoryGroups).toEqual([['magic']]);
    // Nothing is taken from the picks on the word of an answer with a gap.
    expect(lastSearch().environments).toEqual(['client']);
    expect(writes).toEqual([]);
    // What the answer does not list is searched by, so it can still be taken back.
    expect(checkbox(container, 'Magic')?.checked).toBe(true);

    press(button(panel(container), 'Retry'));

    await waitUntil(
      () => commands.getSearchCapabilities.mock.calls.length === 2,
    );
  });

  it('should_send_several_loaders_in_one_order_however_they_are_picked', async () => {
    const { container } = mount();

    await waitForText(container, 'Loader');

    press(checkbox(container, 'Quilt'));
    press(checkbox(container, 'Fabric'));
    press(checkbox(container, 'Forge'));

    await waitUntil(() => lastSearch().loaders?.length === 3);
    expect(lastSearch().loaders).toEqual(['fabric', 'forge', 'quilt']);

    // A group opened by hand stays open when the picks change.
    press(button(panel(container), 'License'));
    press(checkbox(container, 'Open source'));
    await waitUntil(() => lastSearch().openSource === true);
    expect(checkbox(container, 'Open source')).toBeDefined();
    queryTest.expectNothingLeaked();
  });

  it('should_clear_the_query_and_the_filters_when_nothing_is_found', async () => {
    commands.searchContent.mockResolvedValue({ ...RESULT, items: [] });
    const { container, writes } = mount(
      {
        query: 'nothing',
        openSource: true,
        gameVersions: ['1.20.1'],
        loaders: ['fabric'],
      },
      { loader: { value: 'fabric', isLocked: true } },
    );

    await waitForText(container, 'Reset search and filters');
    press(button(container, 'Reset search and filters'));

    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ loaders: ['fabric'] });
    expect(writes[0]?.query).toBeUndefined();
    expect(writes[0]?.openSource).toBeUndefined();
    expect(writes[0]?.gameVersions).toBeUndefined();
    await waitUntil(() => !container.textContent.includes('Reset search'));
    expect(container.querySelector<HTMLInputElement>('input')?.value).toBe('');
  });

  it('should_leave_the_value_picked_and_the_page_when_its_lock_is_taken_off', async () => {
    const { container, writes } = mount(
      { gameVersions: ['1.20.1'], page: 3 },
      { gameVersion: { value: '1.20.1', isLocked: true } },
    );

    await waitForText(container, 'Game version');
    press(button(panel(container), 'Unlock 1.20.1'));

    expect(writes).toEqual([
      expect.objectContaining({
        gameVersions: ['1.20.1'],
        unlockedGameVersion: true,
        page: 3,
      }),
    ]);
  });

  it('should_keep_a_locked_version_and_loader_under_the_mouse_and_the_keyboard', async () => {
    const { container, writes } = mount(
      { gameVersions: ['1.20.1'], loaders: ['fabric'] },
      {
        gameVersion: { value: '1.20.1', isLocked: true },
        loader: { value: 'fabric', isLocked: true },
      },
    );

    await waitForText(container, 'Loader');

    const locked = [
      ...panel(container).querySelectorAll<HTMLElement>(
        '[aria-disabled="true"]',
      ),
    ];

    expect(locked.map((element) => element.textContent)).toEqual([
      '1.20.1Set by the instance',
      'FabricSet by the instance',
    ]);
    // Reached by the keyboard: not `disabled`.
    expect(locked.every((element) => !element.hasAttribute('disabled'))).toBe(
      true,
    );
    expect(checkbox(container, 'Forge')).toBeUndefined();

    for (const element of locked) {
      element.focus();
      expect(document.activeElement).toBe(element);
      element.click();

      for (const key of ['Enter', ' ', 'Delete']) {
        element.dispatchEvent(
          new KeyboardEvent('keydown', { key, bubbles: true }),
        );
        element.dispatchEvent(
          new KeyboardEvent('keyup', { key, bubbles: true }),
        );
      }
    }

    flush();

    // What the instance gives is not counted and not reset.
    expect(button(panel(container), 'Reset')?.disabled).toBe(true);
    expect(writes).toEqual([]);
    expect(lastSearch()).toMatchObject({
      gameVersions: ['1.20.1'],
      loaders: ['fabric'],
    });
  });
});
