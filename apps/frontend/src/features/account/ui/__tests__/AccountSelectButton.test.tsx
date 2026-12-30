import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Errors from '@/features/errors';
import type * as Ipc from '@/platform/ipc';

import { closeDialog, GlobalDialogRenderer } from '@/shared/dialogs';
import { button } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

import type { Account } from '../../model/account';

import { account } from './accountFixtures';

const mocks = vi.hoisted(() => ({
  listAccounts: vi.fn<() => Promise<Account[]>>(),
  changeAccount: vi.fn<(id: string) => Promise<void>>(),
  logout: vi.fn<(id: string) => Promise<void>>(),
  showError: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    authCommands: {
      ...original.authCommands,
      listAccounts: mocks.listAccounts,
      changeAccount: mocks.changeAccount,
      logout: mocks.logout,
    },
  };
});

vi.mock('@/features/errors', async (importOriginal) => ({
  ...(await importOriginal<typeof Errors>()),
  showError: mocks.showError,
}));

import { AccountSelectButton } from '../AccountSelectButton';

const { mount } = setupQueryTest();

// What the backend holds.
let accounts: Account[] = [];

beforeEach(() => {
  accounts = [account('alex', true), account('steve')];
  vi.clearAllMocks();
  mocks.listAccounts.mockImplementation(async () => accounts);
  mocks.changeAccount.mockImplementation(async (id) => {
    accounts = accounts.map((item) => ({ ...item, active: item.id === id }));
  });
  mocks.logout.mockImplementation(async (id) => {
    accounts = accounts.filter((item) => item.id !== id);
  });
});

const row = (name: string) =>
  document.querySelector<HTMLElement>(`li[aria-label="${name}"]`);

// The button of a row that reads as the account is the one activating it.
const activateButton = (name: string) =>
  [...row(name)!.querySelectorAll('button')].find((element) =>
    element.textContent.includes(name),
  )!;

const isCurrent = (name: string) =>
  activateButton(name).getAttribute('aria-current') === 'true';

const openMenu = async () => {
  const view = mount(() => (
    <>
      <AccountSelectButton />
      <GlobalDialogRenderer />
    </>
  ));

  button(view.container, 'Account')!.click();
  await waitUntil(() => expect(row('steve')).not.toBeNull());

  return view;
};

describe('AccountSelectButton', () => {
  it('should_write_the_name_of_the_current_account_when_asked_to', async () => {
    const { container } = mount(() => <AccountSelectButton showName />);

    await waitUntil(() =>
      expect(button(container, 'alex')).not.toBeUndefined(),
    );
  });

  it('makes the chosen account the current one', async () => {
    await openMenu();
    expect(isCurrent('alex')).toBe(true);

    activateButton('steve').click();

    await waitUntil(() => expect(isCurrent('steve')).toBe(true));
    expect(isCurrent('alex')).toBe(false);
    expect(mocks.changeAccount.mock.calls[0]![0]).toBe('id-steve');
  });

  it('logs the removed account out and takes it off the list', async () => {
    await openMenu();

    button(row('steve')!, 'Remove Account')!.click();

    await waitUntil(() => expect(row('steve')).toBeNull());
    expect(row('alex')).not.toBeNull();
    expect(mocks.logout.mock.calls[0]![0]).toBe('id-steve');
  });

  it('reports a failed switch and keeps the current account', async () => {
    const err = new Error('refused');
    mocks.changeAccount.mockRejectedValue(err);
    await openMenu();

    activateButton('steve').click();

    await waitUntil(() =>
      expect(mocks.showError).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ title: 'Failed to change account', err }),
      ),
    );
    expect(isCurrent('alex')).toBe(true);
  });

  it('reports a failed removal and keeps the account listed', async () => {
    const err = new Error('refused');
    mocks.logout.mockRejectedValue(err);
    await openMenu();

    button(row('steve')!, 'Remove Account')!.click();

    await waitUntil(() =>
      expect(mocks.showError).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          title: 'Failed to logout from account',
          err,
        }),
      ),
    );
    expect(row('steve')).not.toBeNull();
  });

  it('opens the offline account dialog from the menu', async () => {
    await openMenu();

    button(document.body, 'Add offline account')!.click();

    await waitUntil(() =>
      expect(document.body.textContent).toContain('Create offline account'),
    );
    closeDialog('createOfflineAccount');
  });
});
