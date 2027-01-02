import { flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { isBlocked } from '@/test/dom';
import {
  alert,
  deferredCalls,
  hasSkeleton,
  newQueryClient,
  retryButton,
  setupQueryTest,
} from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

import type { Account } from '../../model/account';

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
import { account, usernames } from './accountFixtures';

const calls = deferredCalls(listAccounts);
const { answer, fail } = calls;
const queryTest = setupQueryTest();
const { state, unmountAll } = queryTest;

/** Mounts the menu as the sidebar does, under the sidebar's loading boundary. */
const mount = (client = newQueryClient()) =>
  queryTest.mount(
    () => (
      <AccountsMenu
        onActivate={() => {}}
        onCreate={() => {}}
        onLogout={() => {}}
      />
    ),
    client,
  );

const hasLoginMethods = (container: HTMLElement) =>
  container.textContent.includes('Sign in');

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
    expect(state.diagnostics).toEqual([]);
    expect(state.outerFallbackShown).toBe(false);
  });

  it('says there are no accounts for an empty list', async () => {
    const { container } = mount();

    await answer(0, []);
    await waitUntil(() =>
      expect(container.textContent).toContain('Add an account'),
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
    await waitUntil(() => expect(isBlocked(retryButton(container))).toBe(true));
    retryButton(container).click();
    flush();
    expect(listAccounts).toHaveBeenCalledTimes(2);

    await answer(1, LIST);
    await showsAccounts(container, ['alex', 'steve']);

    expect(alert(container)).toBeNull();
    expect(listAccounts).toHaveBeenCalledTimes(2);
    expect(state.outerFallbackShown).toBe(false);
  });

  it('keeps the accounts while an invalidation refetches, then shows the answer', async () => {
    const { client, container } = mount();

    await answer(0, LIST);
    await showsAccounts(container, ['alex', 'steve']);

    void client.invalidateQueries({ queryKey: accountKeys.list() });
    await vi.waitFor(() => expect(calls.count).toBe(2));
    flush();

    expect(usernames(container)).toEqual(['alex', 'steve']);
    expect(hasSkeleton(container)).toBe(false);

    await answer(1, [account('steve', true), account('alex')]);
    await showsAccounts(container, ['steve', 'alex']);
    expect(state.outerFallbackShown).toBe(false);
  });

  it('shows the cached accounts at once when opened again', async () => {
    const { client, container } = mount();

    await answer(0, LIST);
    await showsAccounts(container, ['alex', 'steve']);
    unmountAll();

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
