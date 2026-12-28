import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Errors from '@/features/errors';
import type * as Ipc from '@/platform/ipc';
import type * as UiKit from '@/shared/ui-kit';

import { formatBytes } from '@/shared/format';
import { button } from '@/test/dom';
import { newQueryClient, setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const mocks = vi.hoisted(() => ({
  clearCache: vi.fn<() => Promise<string>>(),
  getCacheUsage: vi.fn(),
  isCacheBusy: vi.fn<() => Promise<boolean>>(),
  showError: vi.fn(),
  showToast: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<typeof Ipc>()),
  settingsCommands: {
    clearCache: mocks.clearCache,
    getCacheUsage: mocks.getCacheUsage,
    isCacheBusy: mocks.isCacheBusy,
  },
}));
vi.mock('@/features/errors', async (importOriginal) => ({
  ...(await importOriginal<typeof Errors>()),
  showError: mocks.showError,
}));
vi.mock('@/shared/ui-kit', async (importOriginal) => ({
  ...(await importOriginal<typeof UiKit>()),
  showToast: mocks.showToast,
}));

import { ClearCacheEntry } from '../ClearCacheEntry';

// What a content list keeps its answers under.
const CONTENT_QUERY = ['content', 'providers'];

const { mount } = setupQueryTest();

const usageOf = (bytes: number) => ({ entries: [{ kind: 'content', bytes }] });

// What the caches take, by the backend.
let size = 0;

beforeEach(() => {
  size = 2048;
  vi.clearAllMocks();
  mocks.getCacheUsage.mockImplementation(async () => usageOf(size));
  mocks.isCacheBusy.mockResolvedValue(false);
  mocks.clearCache.mockImplementation(async () => {
    size = 0;

    return 'cleared';
  });
});

const render = () => {
  const client = newQueryClient();
  const { container } = mount(() => <ClearCacheEntry />, client);

  return {
    client,
    container,
    clear: () => button(container, 'Clear cache')!,
  };
};

const shows = (container: HTMLElement, text: string) =>
  waitUntil(() => expect(container.textContent).toContain(text));

const enabled = (clear: () => HTMLButtonElement) =>
  waitUntil(() => expect(clear().disabled).toBe(false));

describe('ClearCacheEntry', () => {
  it('clears, then shows the new size and reads the content again', async () => {
    const view = render();
    view.client.setQueryData(CONTENT_QUERY, []);
    await shows(view.container, formatBytes(2048, 'en'));
    await enabled(view.clear);

    view.clear().click();

    await shows(view.container, formatBytes(0, 'en'));
    expect(mocks.clearCache).toHaveBeenCalledTimes(1);
    expect(view.client.getQueryState(CONTENT_QUERY)?.isInvalidated).toBe(true);
    expect(mocks.showToast).not.toHaveBeenCalled();
  });

  it('says to try later when the app turned busy meanwhile', async () => {
    mocks.clearCache.mockResolvedValue('busy');
    const view = render();
    await enabled(view.clear);

    view.clear().click();

    await waitUntil(() =>
      expect(mocks.showToast).toHaveBeenCalledExactlyOnceWith({
        title:
          'Something is being installed or downloaded right now. Try again when it is done.',
      }),
    );
  });

  it('reports a failed clear', async () => {
    const err = new Error('locked');
    mocks.clearCache.mockRejectedValue(err);
    const view = render();
    await enabled(view.clear);

    view.clear().click();

    await waitUntil(() =>
      expect(mocks.showError).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ title: 'Failed to clear the cache', err }),
      ),
    );
  });

  it('refuses to clear while something is being installed', async () => {
    mocks.isCacheBusy.mockResolvedValue(true);
    const view = render();

    await shows(view.container, 'Unavailable while something is being');

    expect(view.clear().disabled).toBe(true);
  });

  it('stays usable when it cannot be told whether the app is busy', async () => {
    mocks.isCacheBusy.mockRejectedValue(new Error('unknown'));
    const view = render();

    await enabled(view.clear);
    expect(view.clear().disabled).toBe(false);
  });
});
