import { render } from '@solidjs/web';
import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { flush, Loading } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';

import type { Java } from '../../model/java';

import { deferred, type Deferred } from '../../../../test/deferred';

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

/** Each call of `list` waits for an answer the test gives. */
let answers: Deferred<Java[]>[] = [];
const disposers: (() => void)[] = [];
let diagnostics: string[] = [];
let outerFallbackShown = false;

beforeEach(() => {
  answers = [];
  diagnostics = [];
  outerFallbackShown = false;
  list.mockImplementation(() => {
    const answer = deferred<Java[]>();

    answers.push(answer);

    return answer.promise;
  });

  for (const level of ['warn', 'error'] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      diagnostics.push(args.map(String).join(' '));
    });
  }
});

afterEach(() => {
  disposers.splice(0).forEach((dispose) => dispose());
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

const newClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false } } });

const OuterFallback = () => {
  outerFallbackShown = true;

  return null;
};

/** Mounts the table as the settings pane does, under an outer loading boundary. */
const mount = (client = newClient()) => {
  const container = document.createElement('div');

  document.body.append(container);
  disposers.push(
    render(
      () => (
        <QueryClientProvider client={client}>
          <I18nProvider
            resources={LOCALE_RESOURCES}
            fallbackLocale={LOCALES.En}
          >
            <Loading fallback={<OuterFallback />}>
              <JavaVersionsTable />
            </Loading>
          </I18nProvider>
        </QueryClientProvider>
      ),
      container,
    ),
  );
  flush();

  return { client, container };
};

const paths = (container: HTMLElement) =>
  [...container.querySelectorAll('input')].map((input) => input.value);

const hasSkeleton = (container: HTMLElement) =>
  container.querySelector('[data-animate]') !== null;

const alert = (container: HTMLElement) =>
  container.querySelector('[role="alert"]');

const retryButton = (container: HTMLElement) =>
  alert(container)!.querySelector('button')!;

const answer = async (index: number, value: Java[]) => {
  await vi.waitFor(() => expect(answers.length).toBeGreaterThan(index));
  answers[index]!.resolve(value);
};

const fail = async (index: number) => {
  await vi.waitFor(() => expect(answers.length).toBeGreaterThan(index));
  answers[index]!.reject(new Error('list failed'));
};

/** Waits for the condition, flushing the pending updates on each try. */
const waitUntil = (check: () => void) =>
  vi.waitFor(() => {
    flush();
    check();
  });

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
    expect(diagnostics).toEqual([]);
    expect(outerFallbackShown).toBe(false);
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
    expect(outerFallbackShown).toBe(false);
  });

  it('shows the cached rows at once on a second mount', async () => {
    const { client, container } = mount();

    await answer(0, LIST);
    await showsRows(container, ROWS);
    disposers.splice(0).forEach((dispose) => dispose());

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
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    flush();

    expect(paths(container)).toEqual(ROWS);
    expect(hasSkeleton(container)).toBe(false);

    await answer(1, [java(21, 'D:/jdk-21/javaw.exe')]);
    await showsRows(container, ['', 'D:/jdk-21/javaw.exe', '', '']);
    expect(outerFallbackShown).toBe(false);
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
    expect(outerFallbackShown).toBe(false);
  });
});
