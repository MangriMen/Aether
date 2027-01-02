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

const reopenMenu = async (container: HTMLElement, name: string) => {
  button(container, 'Account')!.click();
  await waitUntil(() => expect(row(name)).not.toBeNull());
};

const askToRemove = async (name: string) => {
  button(row(name)!, 'Remove account')!.click();
  await waitUntil(() =>
    expect(document.body.textContent).toContain(
      `Remove the account “${name}”?`,
    ),
  );
};

const openMenu = async (name = 'steve') => {
  const view = mount(() => (
    <>
      <AccountSelectButton />
      <GlobalDialogRenderer />
    </>
  ));

  await reopenMenu(view.container, name);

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

  it('logs the removed account out once confirmed', async () => {
    const view = await openMenu();

    await askToRemove('steve');
    expect(mocks.logout).not.toHaveBeenCalled();
    button(document.body, 'Remove')!.click();

    await waitUntil(() => expect(mocks.logout).toHaveBeenCalledOnce());
    expect(mocks.logout.mock.calls[0]![0]).toBe('id-steve');

    await reopenMenu(view.container, 'alex');
    await waitUntil(() => expect(row('steve')).toBeNull());
  });

  it.each([
    // What Enter does on the focused button.
    ['Enter', () => (document.activeElement as HTMLButtonElement).click()],
    [
      'Escape',
      () =>
        document.activeElement!.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
        ),
    ],
  ])('should_keep_the_account_when_the_question_gets_%s', async (_, press) => {
    const view = await openMenu();

    await askToRemove('steve');
    await waitUntil(() =>
      expect(document.activeElement?.textContent).toBe('Cancel'),
    );
    press();

    // The focus is back on the button of the menu.
    await waitUntil(() =>
      expect(document.activeElement).toBe(button(view.container, 'Account')),
    );
    expect(mocks.logout).not.toHaveBeenCalled();
  });

  it.each([
    ['another', 'steve', ['alex', 'steve'], undefined],
    ['the current one', 'alex', ['alex', 'steve'], 'another one will become'],
    ['the only one', 'alex', ['alex'], 'you will have to add one'],
  ])(
    'should_tell_what_follows_when_removing_%s',
    async (_, name, names, note) => {
      accounts = names.map((item) => account(item, item === 'alex'));
      await openMenu(name);

      await askToRemove(name);

      const text = document.body.textContent;
      expect(text).toContain('Your instances and worlds stay.');
      expect(text.includes('It is the')).toBe(note !== undefined);
      expect(text).toContain(note ?? '');
      button(document.body, 'Cancel')!.click();
    },
  );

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

    await askToRemove('steve');
    button(document.body, 'Remove')!.click();

    await waitUntil(() =>
      expect(mocks.showError).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          title: 'Failed to sign out of the account',
          err,
        }),
      ),
    );
    await reopenMenu(document.body, 'steve');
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
