import { describe, expect, it, vi } from 'vitest';

import type {
  CacheUsageDto,
  StorageUsageDto,
} from '@/platform/bindings/settings';
import type * as Ipc from '@/platform/ipc';

import {
  alert,
  deferredCalls,
  hasSkeleton,
  newQueryClient,
  retryButton,
  setupQueryTest,
} from '@/test/queryTest';
import { settle } from '@/test/settle';
import { waitForText, waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  getStorageUsage: vi.fn<() => Promise<StorageUsageDto>>(),
  getCacheUsage: vi.fn<() => Promise<CacheUsageDto>>(),
  isCacheBusy: vi.fn<() => Promise<boolean>>(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    settingsCommands: { ...original.settingsCommands, ...commands },
  };
});

import { settingsCache } from '@/features/settings';

import { StoragePane } from '../StoragePane';

const disk = deferredCalls(commands.getStorageUsage);
const cache = deferredCalls(commands.getCacheUsage);
const busy = deferredCalls(commands.isCacheBusy);
const queryTest = setupQueryTest();
const { state, expectNothingLeaked } = queryTest;

const DISK: StorageUsageDto = {
  entries: [
    { kind: 'minecraft', bytes: 1024 },
    { kind: 'java', bytes: 2048 },
    { kind: 'instances', bytes: 4096 },
  ],
};
const CACHE: CacheUsageDto = {
  entries: [{ kind: 'icons', bytes: 2048 }],
};

// As in the app: a fresh answer is not asked again by another observer.
const mount = (client = newQueryClient({ staleTime: 60_000 })) =>
  queryTest.mount(() => <StoragePane />, client);

const clearButton = (container: HTMLElement) =>
  [...container.querySelectorAll('button')].find(
    (button) => button.textContent === 'Clear cache',
  )!;

describe('StoragePane', () => {
  it('should_show_a_skeleton_then_the_disk_usage_when_it_is_measured', async () => {
    const { container } = mount();

    expect(hasSkeleton(container)).toBe(true);
    expect(container.textContent).not.toContain('Used:');

    await disk.answer(0, DISK);
    await cache.answer(0, CACHE);
    await busy.answer(0, false);
    await waitForText(container, 'Used:');
    await waitForText(container, 'Takes');

    expect(hasSkeleton(container)).toBe(false);
    expect(alert(container)).toBeNull();

    expect(container.textContent).toContain('Used: 7 kB');
    expect(container.textContent).toMatch(/Shared by all instances\s*3 kB/);
    expect(container.textContent).toMatch(/Belongs to instances\s*4 kB/);
    expect(container.textContent).toMatch(/Minecraft\s*1 kB/);
    expect(container.textContent).toMatch(/Java\s*2 kB/);
    expect(container.textContent).toMatch(/Instances\s*4 kB/);
    expect(container.textContent).toContain('Takes 2 kB');
    expectNothingLeaked();
  });

  it('should_measure_the_disk_again_when_retried_after_a_failure', async () => {
    const { container } = mount();

    await cache.answer(0, CACHE);
    await busy.answer(0, false);
    await disk.fail(0);
    await waitUntil(() =>
      expect(alert(container)?.textContent).toContain(
        'Could not measure the folders.',
      ),
    );

    retryButton(container).click();
    await disk.answer(1, DISK);
    await waitForText(container, 'Used:');

    expect(alert(container)).toBeNull();
    expect(state.outerErrorShown).toBe(false);
    expect(state.outerFallbackShown).toBe(false);
  });

  it('should_show_an_error_for_the_cache_size_alone_when_it_cannot_be_read', async () => {
    const { container } = mount();

    await disk.answer(0, DISK);
    await busy.answer(0, false);
    await cache.fail(0);
    await waitUntil(() =>
      expect(alert(container)?.textContent).toContain(
        'Could not read the cache size.',
      ),
    );

    expect(container.textContent).toContain('Used:');
    expect(clearButton(container).disabled).toBe(false);

    retryButton(container).click();
    await cache.answer(1, CACHE);
    await waitForText(container, 'Takes');

    expect(alert(container)).toBeNull();
    expect(state.outerErrorShown).toBe(false);
  });

  it('should_keep_the_clear_button_usable_when_the_busy_question_fails', async () => {
    const { container } = mount();

    expect(clearButton(container).disabled).toBe(true);

    await busy.fail(0);
    await waitUntil(() => expect(clearButton(container).disabled).toBe(false));

    expect(alert(container)).toBeNull();
    expectNothingLeaked();
  });

  it('should_block_the_clear_button_at_once_when_busy_is_told_while_it_is_asked', async () => {
    const { client, container } = mount();

    await settingsCache.setCacheBusy(client, true);
    await waitForText(container, 'Unavailable while');

    expect(clearButton(container).disabled).toBe(true);

    // The answer asked before the event comes late and is dropped.
    await busy.answer(0, false);
    // query-core notifies on a timer.
    await new Promise((resolve) => setTimeout(resolve));
    settle();

    expect(clearButton(container).disabled).toBe(true);

    await settingsCache.setCacheBusy(client, false);
    await waitUntil(() => expect(clearButton(container).disabled).toBe(false));

    expect(container.textContent).not.toContain('Unavailable while');
    expectNothingLeaked();
  });

  it('should_not_hold_the_page_when_busy_is_asked_again_on_opening', async () => {
    const first = mount();

    await disk.answer(0, DISK);
    await cache.answer(0, CACHE);
    await busy.answer(0, true);
    await waitForText(first.container, 'Unavailable while');
    queryTest.unmountAll();

    const { container } = mount(first.client);

    // Asked again on opening; the last answer shows meanwhile.
    await vi.waitFor(() => expect(busy.count).toBe(2));
    await waitForText(container, 'Used:');

    expect(container.textContent).toContain('Unavailable while');
    expect(clearButton(container).disabled).toBe(true);

    await busy.answer(1, false);
    await waitUntil(() => expect(clearButton(container).disabled).toBe(false));

    expectNothingLeaked();
  });
});
