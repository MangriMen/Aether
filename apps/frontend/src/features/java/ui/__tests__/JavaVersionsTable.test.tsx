import { flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import type { Java } from '../../model/java';

import {
  alert,
  deferredCalls,
  hasSkeleton,
  newQueryClient,
  retryButton,
  setupQueryHarness,
} from '../../../../test/queryBoundaryHarness';
import { waitUntil } from '../../../../test/waitUntil';

const list = vi.hoisted(() => vi.fn<() => Promise<Java[]>>());

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    javaCommands: {
      ...original.javaCommands,
      list,
      getActiveInstallations: () => Promise.resolve([]),
    },
  };
});

vi.mock('@tauri-apps/plugin-os', () => ({ platform: () => 'windows' }));

import { javaKeys } from '../../api/javaQueryKeys';
import { JavaVersionsTable } from '../JavaVersionsTable';

const java = (majorVersion: number, path: string): Java => ({
  majorVersion,
  version: `${majorVersion}.0.1`,
  architecture: 'x64',
  path,
});

const calls = deferredCalls(list);
const { answer, fail } = calls;
const harness = setupQueryHarness();
const { state, unmountAll } = harness;

/** Mounts the table as the settings pane does, under an outer loading boundary. */
const mount = (client = newQueryClient()) =>
  harness.mount(() => <JavaVersionsTable />, client);

const paths = (container: HTMLElement) =>
  [...container.querySelectorAll('input')].map((input) => input.value);

const showsRows = (container: HTMLElement, expected: string[]) =>
  waitUntil(() => expect(paths(container)).toEqual(expected));

const LIST = [java(21, 'C:/jdk-21/javaw.exe'), java(17, 'C:/jdk-17/javaw.exe')];
const ROWS = ['', 'C:/jdk-21/javaw.exe', 'C:/jdk-17/javaw.exe', ''];

describe('JavaVersionsTable', () => {
  it('shows a skeleton, then the rows, with no error and no diagnostics', async () => {
    const { container } = mount();

    expect(hasSkeleton(container)).toBe(true);
    expect(paths(container)).toEqual([]);

    await answer(0, LIST);
    await showsRows(container, ROWS);

    expect(hasSkeleton(container)).toBe(false);
    expect(alert(container)).toBeNull();
    expect(state.diagnostics).toEqual([]);
    expect(state.outerFallbackShown).toBe(false);
  });

  it('shows an error and loads again on retry, busy until the answer', async () => {
    const { container } = mount();

    await fail(0);
    await waitUntil(() => expect(alert(container)).not.toBeNull());

    retryButton(container).click();
    await waitUntil(() => expect(retryButton(container).disabled).toBe(true));
    retryButton(container).click();
    flush();
    expect(list).toHaveBeenCalledTimes(2);

    await answer(1, LIST);
    await showsRows(container, ROWS);

    expect(alert(container)).toBeNull();
    expect(list).toHaveBeenCalledTimes(2);
    expect(state.outerFallbackShown).toBe(false);
  });

  it('shows the cached rows at once on a second mount', async () => {
    const { client, container } = mount();

    await answer(0, LIST);
    await showsRows(container, ROWS);
    unmountAll();

    const second = mount(client);

    expect(hasSkeleton(second.container)).toBe(false);
    expect(paths(second.container)).toEqual(ROWS);
  });

  it('keeps the rows when the query is removed from the cache', async () => {
    const { client, container } = mount();

    await answer(0, LIST);
    await showsRows(container, ROWS);

    client.removeQueries({ queryKey: javaKeys.list() });
    flush();

    expect(paths(container)).toEqual(ROWS);
    expect(hasSkeleton(container)).toBe(false);
  });

  it('keeps the rows while an invalidation refetches, then shows the answer', async () => {
    const { client, container } = mount();

    await answer(0, LIST);
    await showsRows(container, ROWS);

    void client.invalidateQueries({ queryKey: javaKeys.list() });
    await vi.waitFor(() => expect(calls.count).toBe(2));
    flush();

    expect(paths(container)).toEqual(ROWS);
    expect(hasSkeleton(container)).toBe(false);

    await answer(1, [java(21, 'D:/jdk-21/javaw.exe')]);
    await showsRows(container, ['', 'D:/jdk-21/javaw.exe', '', '']);
    expect(state.outerFallbackShown).toBe(false);
  });

  it('keeps the rows when a refetch fails', async () => {
    const { client, container } = mount();

    await answer(0, LIST);
    await showsRows(container, ROWS);

    void client.refetchQueries({ queryKey: javaKeys.list() });
    await fail(1);
    await waitUntil(() =>
      expect(client.getQueryState(javaKeys.list())?.status).toBe('error'),
    );

    expect(paths(container)).toEqual(ROWS);
    expect(alert(container)).toBeNull();
    expect(state.outerFallbackShown).toBe(false);
  });
});
