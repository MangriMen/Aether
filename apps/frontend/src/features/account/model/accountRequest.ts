import { createRoot, createSignal } from 'solid-js';

/** What asked for an account, for the accounts menu to open for. */
export type AccountRequest = {
  instanceName: string;
  /** Goes on with what was asked for, once there is an account. */
  onAccount: () => void;
  /** Takes the focus back when the menu goes. */
  returnTo: () => HTMLElement | undefined;
};

// One menu, in the sidebar, for every button that may need it.
const [accountRequest, setAccountRequest] = createRoot(() =>
  createSignal<AccountRequest | null>(null, { ownedWrite: true }),
);

export { accountRequest };

let menuCount = 0;

/** Returns what takes the menu off again. */
export const registerAccountMenu = () => {
  menuCount += 1;

  return () => {
    menuCount -= 1;
  };
};

/** `false` when there is no menu to ask in. */
export const requestAccount = (request: AccountRequest) => {
  if (menuCount === 0) {
    return false;
  }

  setAccountRequest(() => request);
  return true;
};

export const clearAccountRequest = () => {
  setAccountRequest(null);
};
