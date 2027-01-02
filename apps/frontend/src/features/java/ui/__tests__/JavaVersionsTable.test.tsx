import { flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { deferred } from '@/test/deferred';
import { group, isBlocked } from '@/test/dom';
import {
  alert,
  deferredCalls,
  hasSkeleton,
  newQueryClient,
  retryButton,
  setupQueryTest,
} from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

import type { Java } from '../../model/java';

const { list, getActiveInstallations, edit, testJre } = vi.hoisted(() => ({
  list: vi.fn<() => Promise<Java[]>>(),
  getActiveInstallations: vi.fn<() => Promise<number[]>>(),
  edit: vi.fn(),
  testJre: vi.fn<() => Promise<Java>>(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    javaCommands: {
      ...original.javaCommands,
      list,
      getActiveInstallations,
      edit,
      testJre,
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
const active = deferredCalls(getActiveInstallations);
const queryTest = setupQueryTest();
const { state, unmountAll, expectNothingLeaked } = queryTest;

/** Mounts the table as the settings pane does, under an outer loading boundary. */
const mount = (client = newQueryClient()) =>
  queryTest.mount(() => <JavaVersionsTable />, client);

const pathInput = (container: HTMLElement, majorVersion: number) =>
  container.querySelector<HTMLInputElement>(
    `input[aria-label="Java ${majorVersion} path"]`,
  );

/** The paths of the offered versions, newest first; empty while there are no rows. */
const paths = (container: HTMLElement) =>
  [25, 21, 17, 8].flatMap(
    (majorVersion) => pathInput(container, majorVersion)?.value ?? [],
  );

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

  it('should_show_a_path_example_of_the_version_of_the_row', async () => {
    const { container } = mount();

    await answer(0, LIST);
    await showsRows(container, ROWS);

    for (const version of [25, 8]) {
      expect(pathInput(container, version)!.placeholder).toBe(
        `C:\\Program Files\\Java\\jdk-${version}\\bin\\javaw.exe`,
      );
    }
  });

  it('shows an error and loads again on retry, busy until the answer', async () => {
    const { container } = mount();

    await fail(0);
    await waitUntil(() => expect(alert(container)).not.toBeNull());

    retryButton(container).click();
    await waitUntil(() => expect(isBlocked(retryButton(container))).toBe(true));
    retryButton(container).click();
    flush();
    expect(list).toHaveBeenCalledTimes(2);

    await fail(1);
    await waitUntil(() =>
      expect(isBlocked(retryButton(container))).toBe(false),
    );

    retryButton(container).click();
    await waitUntil(() => expect(isBlocked(retryButton(container))).toBe(true));
    await answer(2, LIST);
    await showsRows(container, ROWS);

    expect(alert(container)).toBeNull();
    expect(list).toHaveBeenCalledTimes(3);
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

  it('shows the rows before the active installations answer, then marks the installing one', async () => {
    const { container } = mount();

    await answer(0, LIST);
    await showsRows(container, ROWS);

    expect(active.count).toBe(1);
    expect(pathInput(container, 17)!.disabled).toBe(false);

    await active.answer(0, [17]);
    await waitUntil(() =>
      expect(pathInput(container, 17)!.disabled).toBe(true),
    );

    expect(pathInput(container, 21)!.disabled).toBe(false);
    expectNothingLeaked();
  });

  const type = (input: HTMLInputElement, value: string) => {
    input.value = value;
    input.dispatchEvent(new InputEvent('input', { bubbles: true }));
    flush();
  };

  it('keeps the typed path while a refetch answers the same list', async () => {
    const { client, container } = mount();

    await answer(0, LIST);
    await showsRows(container, ROWS);
    type(pathInput(container, 17)!, 'E:/typed');

    const refetch = client.refetchQueries({ queryKey: javaKeys.list() });
    await answer(1, [...LIST]);
    await refetch;
    flush();

    expect(pathInput(container, 17)!.value).toBe('E:/typed');
  });

  it('keeps the typed path when another version appears in the list', async () => {
    const { client, container } = mount();

    await answer(0, LIST);
    await showsRows(container, ROWS);
    type(pathInput(container, 17)!, 'E:/typed');

    const refetch = client.refetchQueries({ queryKey: javaKeys.list() });
    await answer(1, [...LIST, java(8, 'C:/jdk-8/javaw.exe')]);
    await refetch;
    flush();

    expect(paths(container)).toEqual([
      '',
      'C:/jdk-21/javaw.exe',
      'E:/typed',
      'C:/jdk-8/javaw.exe',
    ]);
  });

  it('keeps the test result and the typed path when another row changes', async () => {
    const { client, container } = mount();
    testJre.mockResolvedValue(java(17, 'C:/jdk-17/javaw.exe'));

    await answer(0, LIST);
    await showsRows(container, ROWS);

    const testButton = () =>
      group(container, 'Java 17')!.querySelector('button')!;
    const idle = testButton().textContent;

    testButton().click();
    await waitUntil(() => expect(testButton().textContent).not.toBe(idle));
    const tested = testButton().textContent;
    type(pathInput(container, 17)!, 'E:/typed');

    const refetch = client.refetchQueries({ queryKey: javaKeys.list() });
    await answer(1, [java(21, 'D:/jdk-21/javaw.exe'), LIST[1]!]);
    await refetch;
    flush();

    expect(paths(container)).toEqual([
      '',
      'D:/jdk-21/javaw.exe',
      'E:/typed',
      '',
    ]);
    expect(testButton().textContent).toBe(tested);
  });

  it('puts the saved path back when saving the typed one fails', async () => {
    const { container } = mount();
    edit.mockRejectedValue(new Error('failed'));

    await answer(0, LIST);
    await showsRows(container, ROWS);

    const input = pathInput(container, 17)!;
    type(input, 'E:/typed');
    input.dispatchEvent(new FocusEvent('blur'));

    await showsRows(container, ROWS);
    expect(edit.mock.calls[0]?.[0]).toEqual({
      majorVersion: 17,
      path: 'E:/typed',
    });
  });

  it('saves once when Enter is followed by leaving the field', async () => {
    const { container } = mount();
    const save = deferred<void>();
    edit.mockReset().mockReturnValue(save.promise);

    await answer(0, LIST);
    await showsRows(container, ROWS);

    const input = pathInput(container, 17)!;
    const leave = () => input.dispatchEvent(new FocusEvent('blur'));
    type(input, 'E:/typed');
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
    );
    leave();
    await vi.waitFor(() => expect(edit).toHaveBeenCalled());

    // Saved, but the list is still the old one.
    save.resolve();
    await vi.waitFor(() => expect(calls.count).toBe(2));
    leave();
    await answer(1, [LIST[0]!, java(17, 'E:/typed')]);
    await showsRows(container, ['', 'C:/jdk-21/javaw.exe', 'E:/typed', '']);

    expect(edit).toHaveBeenCalledTimes(1);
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
