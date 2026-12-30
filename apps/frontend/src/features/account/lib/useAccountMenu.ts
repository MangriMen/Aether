import { createEffect, createSignal, onCleanup } from 'solid-js';

import { showDialog } from '@/shared/dialogs';

import type { Account, AccountType } from '../model/account';

import { useChangeAccount, useLogout } from '../api/accountQueries';
import { accountRequest, clearAccountRequest } from '../model/accountRequest';
import { CreateOfflineAccountDialog } from '../ui/CreateOfflineAccountDialog';

/**
 * The state of the accounts menu. It opens from its button, or for what asked for an account,
 * and then the focus goes back there.
 */
export const useAccountMenu = () => {
  const [isOpen, setIsOpen] = createSignal(false);

  // Plain variables: read by the handlers alone, and they outlive the request.
  let returnTo: (() => HTMLElement | undefined) | undefined;
  let isDismissedOutside = false;
  let afterClose: (() => void) | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  onCleanup(() => {
    clearTimeout(timer);
    // The request outlives the component: a menu mounted anew must not open for an old one.
    clearAccountRequest();
  });

  createEffect(accountRequest, (request) => {
    if (request) {
      returnTo = request.returnTo;
      setIsOpen(true);
    }
  });

  const onOpenChange = (value: boolean) => {
    setIsOpen(value);

    if (value) {
      returnTo = undefined;
    } else {
      clearAccountRequest();
    }
  };

  const onInteractOutside = () => {
    isDismissedOutside = true;
  };

  const onCloseAutoFocus = (event: Event) => {
    const target = returnTo?.();
    const action = afterClose;
    const isLeft = isDismissedOutside;

    returnTo = undefined;
    afterClose = undefined;
    isDismissedOutside = false;

    // A press or a move of the focus elsewhere keeps it there.
    if (!isLeft && target?.isConnected) {
      event.preventDefault();
      target.focus();
    }

    if (action) {
      // Once the focus is back: a dialog gives it back to where it found it.
      timer = setTimeout(action);
    }
  };

  const create = (type: AccountType) => {
    // Only offline accounts have a creation dialog.
    if (type !== 'offline') {
      return;
    }

    const onCreated = accountRequest()?.onAccount;

    afterClose = () =>
      showDialog('createOfflineAccount', CreateOfflineAccountDialog, {
        onCreated,
      });
    onOpenChange(false);
  };

  const { mutate: changeAccount } = useChangeAccount();
  const { mutate: logout } = useLogout();

  return {
    isOpen,
    onOpenChange,
    onInteractOutside,
    onCloseAutoFocus,
    create,
    activate: (id: Account['id']) => void changeAccount(id),
    remove: (id: Account['id']) => void logout(id),
  };
};
