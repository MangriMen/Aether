import type { JSX } from '@solidjs/web';
import type { Mock } from 'vitest';

import { render } from '@solidjs/web';
import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { Errored, flush, Loading } from 'solid-js';
import { afterEach, beforeEach, expect, vi } from 'vitest';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';

import { deferred, type Deferred } from './deferred';

// Tests of code on solid-query 6 under its boundaries: real queries, answers the test gives, and
// what leaks past the code under test. `deferredCalls` and `setupQueryTest` register
// `beforeEach`/`afterEach` hooks: call them at the top of a test file.

/** `staleTime` as the app has it keeps answers fresh across the observers of a view. */
export const newQueryClient = (options?: { staleTime?: number }) =>
  new QueryClient({
    defaultOptions: { queries: { retry: false, ...options } },
  });

/** Each call of `command` waits for an answer the test gives, by the call's index. */
export const deferredCalls = <T,>(
  command: Mock<(...args: never[]) => Promise<T>>,
) => {
  let calls: Deferred<T>[] = [];

  beforeEach(() => {
    calls = [];
    command.mockImplementation(() => {
      const call = deferred<T>();

      calls.push(call);

      return call.promise;
    });
  });

  const at = async (index: number) => {
    await vi.waitFor(() => expect(calls.length).toBeGreaterThan(index));

    return calls[index]!;
  };

  return {
    get count() {
      return calls.length;
    },
    answer: async (index: number, value: T) => {
      (await at(index)).resolve(value);
    },
    fail: async (index: number, error: unknown = new Error('failed')) => {
      (await at(index)).reject(error);
    },
  };
};

/**
 * Mounts views under a client, the translations and an outer `<Errored>` and `<Loading>`, which
 * record whether anything reached them. Console warnings and errors are kept in `diagnostics`.
 */
export const setupQueryTest = () => {
  const disposers: (() => void)[] = [];
  const state = {
    diagnostics: [] as string[],
    outerFallbackShown: false,
    outerErrorShown: false,
  };

  beforeEach(() => {
    state.diagnostics = [];
    state.outerFallbackShown = false;
    state.outerErrorShown = false;

    for (const level of ['warn', 'error'] as const) {
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
        state.diagnostics.push(args.map(String).join(' '));
      });
    }
  });

  /** Disposes what is mounted; the client and its cache stay. */
  const unmountAll = () => {
    disposers.splice(0).forEach((dispose) => dispose());
  };

  afterEach(() => {
    unmountAll();
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  const OuterFallback = () => {
    state.outerFallbackShown = true;

    return null;
  };

  const mount = (view: () => JSX.Element, client = newQueryClient()) => {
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
              <Errored
                fallback={() => {
                  state.outerErrorShown = true;

                  return null;
                }}
              >
                <Loading fallback={<OuterFallback />}>{view()}</Loading>
              </Errored>
            </I18nProvider>
          </QueryClientProvider>
        ),
        container,
      ),
    );
    flush();

    return { client, container };
  };

  /** Nothing reached the outer boundaries or the console. */
  const expectNothingLeaked = () => {
    expect(state.diagnostics).toEqual([]);
    expect(state.outerFallbackShown).toBe(false);
    expect(state.outerErrorShown).toBe(false);
  };

  return { state, mount, unmountAll, expectNothingLeaked };
};

export const hasSkeleton = (container: HTMLElement) =>
  container.querySelector('[data-animate]') !== null;

export const alert = (container: HTMLElement) =>
  container.querySelector('[role="alert"]');

export const retryButton = (container: HTMLElement) =>
  alert(container)!.querySelector('button')!;
