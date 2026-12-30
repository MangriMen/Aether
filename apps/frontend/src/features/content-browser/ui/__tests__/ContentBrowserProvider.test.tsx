import { createStore } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import type {
  ContentContextType,
  ContentFilters,
  ContentType,
} from '@/features/content';

import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  instanceCommands: { searchContent: () => new Promise(() => {}) },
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

const provider = (id: string) => ({
  name: id,
  value: { pluginId: 'plugin', capability: { id } },
});

const PROVIDERS = [
  provider('first'),
  provider('second'),
] as ContentBrowserProps['providers'];

const idOf = (capabilityId: string) => ({ pluginId: 'plugin', capabilityId });

const mount = (filters: ContentFilters) => {
  const [store, setStore] = createStore<{ filters: ContentFilters }>({
    filters,
  });
  const setFilters = vi.fn((next: ContentFilters) => {
    setStore((draft) => {
      draft.filters = next;
    });
  });
  const context = [
    store,
    { setFilters, isInstalled: () => false, isInstalling: () => false },
  ] as unknown as ContentContextType;

  queryTest.mount(() => (
    <ContentContext value={context}>
      <ContentBrowser providers={PROVIDERS} />
    </ContentContext>
  ));

  return setFilters;
};

const chosen = (setFilters: ReturnType<typeof mount>) =>
  setFilters.mock.calls.at(-1)?.[0].providerId;

describe('ContentBrowser provider', () => {
  it.each([
    ['none is chosen yet', undefined],
    ['the chosen one is gone', idOf('removed')],
  ])('picks the first provider when %s', async (_, providerId) => {
    const setFilters = mount({ providerId });

    await waitUntil(() => expect(chosen(setFilters)).toEqual(idOf('first')));
    // A correction by the page: no history entry to go back to.
    expect(setFilters.mock.calls.at(-1)).toHaveProperty('1', { replace: true });
  });

  it('leaves a content type that is not offered without a history entry', async () => {
    const setFilters = mount({
      providerId: idOf('second'),
      contentType: 'world' as ContentType,
    });

    await waitUntil(() => expect(setFilters).toHaveBeenCalled());

    expect(setFilters.mock.calls.at(-1)).toHaveProperty('1', { replace: true });
  });

  it('keeps the chosen provider', async () => {
    const setFilters = mount({ providerId: idOf('second') });

    await new Promise((resolve) => setTimeout(resolve));

    expect(setFilters).not.toHaveBeenCalled();
  });
});
