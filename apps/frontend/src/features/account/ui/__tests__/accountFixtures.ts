import type { Account } from '../../model/account';

export const account = (username: string, active = false): Account => ({
  id: `id-${username}`,
  username,
  accountType: 'offline',
  active,
});

/** The usernames of the listed accounts, in the order shown. */
export const usernames = (container: HTMLElement) =>
  [...container.querySelectorAll('li')].map((item) => {
    const name = item.getAttribute('aria-label');

    // Named after the account, and showing that name.
    return name && item.textContent.includes(name) ? name : null;
  });
