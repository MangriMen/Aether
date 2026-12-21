import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it } from 'vitest';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';

import type { Account } from '../../model/account';

import { AccountsList } from '../AccountsList';

const account = (username: string, active = false): Account => ({
  id: `id-${username}`,
  username,
  accountType: 'offline',
  active,
});

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

const mount = (accounts: Account[]) => {
  const container = document.createElement('div');

  document.body.append(container);
  dispose = render(
    () => (
      <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
        <AccountsList
          accounts={accounts}
          onActivate={() => {}}
          onRemove={() => {}}
        />
      </I18nProvider>
    ),
    container,
  );
  flush();

  return container;
};

const usernames = (container: HTMLElement) =>
  [...container.querySelectorAll('li .font-bold')].map(
    (name) => name.textContent,
  );

describe('AccountsList', () => {
  it('lists the active account first, then the others by name', () => {
    const container = mount([
      account('charlie'),
      account('bravo', true),
      account('alpha'),
    ]);

    expect(usernames(container)).toEqual(['bravo', 'alpha', 'charlie']);
  });

  it('says there are no accounts for an empty list', () => {
    const container = mount([]);

    expect(usernames(container)).toEqual([]);
    expect(container.textContent).toContain('Accounts not found');
  });
});
