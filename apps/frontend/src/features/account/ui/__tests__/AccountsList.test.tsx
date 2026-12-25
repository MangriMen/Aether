import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';

import type { Account } from '../../model/account';

import { AccountsList } from '../AccountsList';
import { account, usernames } from './accountFixtures';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

const mount = (
  accounts: Account[],
  onActivate: (id: Account['id']) => void = () => {},
) => {
  const container = document.createElement('div');

  document.body.append(container);
  dispose = render(
    () => (
      <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
        <AccountsList
          accounts={accounts}
          onActivate={onActivate}
          onRemove={() => {}}
        />
      </I18nProvider>
    ),
    container,
  );
  flush();

  return container;
};

describe('AccountsList', () => {
  it('lists the active account first, then the others by name', () => {
    const container = mount([
      account('charlie'),
      account('bravo', true),
      account('alpha'),
    ]);

    expect(usernames(container)).toEqual(['bravo', 'alpha', 'charlie']);
  });

  it('marks the active account as current and does not activate it again', () => {
    const onActivate = vi.fn();
    const container = mount(
      [account('alpha'), account('bravo', true)],
      onActivate,
    );
    const [active, other] = [...container.querySelectorAll('li')].map((card) =>
      card.querySelector('button')!,
    );

    expect(active!.getAttribute('aria-current')).toBe('true');
    expect(other!.hasAttribute('aria-current')).toBe(false);

    active!.click();
    expect(onActivate).not.toHaveBeenCalled();

    other!.click();
    expect(onActivate).toHaveBeenCalledExactlyOnceWith('id-alpha');
  });

  it('says there are no accounts for an empty list', () => {
    const container = mount([]);

    expect(usernames(container)).toEqual([]);
    expect(container.textContent).toContain('Accounts not found');
  });
});
