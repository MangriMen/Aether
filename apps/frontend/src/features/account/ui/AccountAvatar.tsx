import type { Component } from 'solid-js';

import IconMdiAccount from '~icons/mdi/account';

/** The tile an account is drawn with in the list of accounts. */
export const AccountAvatar: Component = () => (
  <span
    class='size-8 rounded-md bg-secondary/secondary flex shrink-0 items-center justify-center'
    aria-hidden='true'
  >
    <IconMdiAccount class='text-xl' />
  </span>
);
