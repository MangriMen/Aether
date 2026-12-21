import type { Account } from '../../model/account';

export const account = (username: string, active = false): Account => ({
  id: `id-${username}`,
  username,
  accountType: 'offline',
  active,
});

/** The usernames of the listed accounts, in the order shown. */
export const usernames = (container: HTMLElement) =>
  [...container.querySelectorAll('li .font-bold')].map(
    (name) => name.textContent,
  );
