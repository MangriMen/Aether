import { render } from '@solidjs/web';
import { QueryClient, QueryClientProvider } from '@tanstack/solid-query';
import { flush, Loading } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';

import type { Account } from '../../model/account';

import { deferred, type Deferred } from '../../../../test/deferred';
import { waitUntil } from '../../../../test/waitUntil';

const listAccounts = vi.hoisted(() => vi.fn<() => Promise<Account[]>>());

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    authCommands: { ...original.authCommands, listAccounts },
  };
});

import { accountKeys } from '../../api/accountQueryKeys';
import { AccountsMenu } from '../AccountsMenu';

const account = (username: string, active = false): Account => ({
  id: `id-${username}`,
  username,
  accountType: 'offline',
  active,
});

/** Each call of `listAccounts` waits for an answer the test gives. */
let answers: Deferred<Account[]>[] = [];
const disposers: (() => void)[] = [];
let diagnostics: string[] = [];
let outerFallbackShown = false;

beforeEach(() => {
  answers = [];
  diagnostics = [];
  outerFallbackShown = false;
  listAccounts.mockImplementation(() => {
    const answer = deferred<Account[]>();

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

/** Mounts the menu as the sidebar does, under the sidebar's loading boundary. */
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
              <AccountsMenu
                onActivate={() => {}}
                onCreate={() => {}}
                onLogout={() => {}}
              />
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

const usernames = (container: HTMLElement) =>
  [...container.querySelectorAll('li .font-bold')].map(
    (name) => name.textContent,
  );

const hasSkeleton = (container: HTMLElement) =>
  container.querySelector('[data-animate]') !== null;

const alert = (container: HTMLElement) =>
  container.querySelector('[role="alert"]');

const retryButton = (container: HTMLElement) =>
  alert(container)!.querySelector('button')!;

const hasLoginMethods = (container: HTMLElement) =>
  container.textContent.includes('Sign in');

const answer = async (index: number, value: Account[]) => {
  await vi.waitFor(() => expect(answers.length).toBeGreaterThan(index));
  answers[index]!.resolve(value);
};

const fail = async (index: number) => {
  await vi.waitFor(() => expect(answers.length).toBeGreaterThan(index));
  answers[index]!.reject(new Error('list failed'));
};

const showsAccounts = (container: HTMLElement, expected: string[]) =>
  waitUntil(() => expect(usernames(container)).toEqual(expected));

const LIST = [account('steve'), account('alex', true)];

describe('AccountsMenu', () => {
  it('shows a skeleton and the login methods, then the sorted accounts', async () => {
    const { container } = mount();

    expect(hasSkeleton(container)).toBe(true);
    expect(hasLoginMethods(container)).toBe(true);
    expect(usernames(container)).toEqual([]);

    await answer(0, LIST);
    await showsAccounts(container, ['alex', 'steve']);

    expect(hasSkeleton(container)).toBe(false);
    expect(alert(container)).toBeNull();
    expect(diagnostics).toEqual([]);
    expect(outerFallbackShown).toBe(false);
  });

  it('says there are no accounts for an empty list', async () => {
    const { container } = mount();

    await answer(0, []);
    await waitUntil(() =>
      expect(container.textContent).toContain('Accounts not found'),
    );

    expect(alert(container)).toBeNull();
  });

  it('shows an error and loads again on retry, busy until the answer', async () => {
    const { container } = mount();

    await fail(0);
    await waitUntil(() =>
      expect(alert(container)?.textContent).toContain(
        'Failed to load the accounts',
      ),
    );
    expect(hasLoginMethods(container)).toBe(true);

    retryButton(container).click();
    await waitUntil(() => expect(retryButton(container).disabled).toBe(true));
    retryButton(container).click();
    flush();
    expect(listAccounts).toHaveBeenCalledTimes(2);

    await answer(1, LIST);
    await showsAccounts(container, ['alex', 'steve']);

    expect(alert(container)).toBeNull();
    expect(listAccounts).toHaveBeenCalledTimes(2);
    expect(outerFallbackShown).toBe(false);
  });

  it('keeps the accounts while an invalidation refetches, then shows the answer', async () => {
    const { client, container } = mount();

    await answer(0, LIST);
    await showsAccounts(container, ['alex', 'steve']);

    void client.invalidateQueries({ queryKey: accountKeys.list() });
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    flush();

    expect(usernames(container)).toEqual(['alex', 'steve']);
    expect(hasSkeleton(container)).toBe(false);

    await answer(1, [account('steve', true), account('alex')]);
    await showsAccounts(container, ['steve', 'alex']);
    expect(outerFallbackShown).toBe(false);
  });

  it('shows the cached accounts at once when opened again', async () => {
    const { client, container } = mount();

    await answer(0, LIST);
    await showsAccounts(container, ['alex', 'steve']);
    disposers.splice(0).forEach((dispose) => dispose());

    // With the menu closed nothing observes the list: it must not be collected.
    expect(
      client.getQueryCache().find({ queryKey: accountKeys.list() })?.gcTime,
    ).toBe(Infinity);

    const second = mount(client);

    expect(hasSkeleton(second.container)).toBe(false);
    expect(usernames(second.container)).toEqual(['alex', 'steve']);
    expect(listAccounts).toHaveBeenCalledTimes(1);
  });
});
