import { createEffect, createSignal, onCleanup } from 'solid-js';

import { showDialog } from '@/shared/dialogs';
import { hasOpenDialog } from '@/shared/ui-kit';

import type { Account, AccountType } from '../model/account';

import { useChangeAccount } from '../api/accountQueries';
import {
  accountRequest,
  clearAccountRequest,
  registerAccountMenu,
  type AccountRequest,
} from '../model/accountRequest';
import { CreateOfflineAccountDialog } from '../ui/CreateOfflineAccountDialog';
import { useRemoveAccountWithConfirmation } from './useRemoveAccountWithConfirmation';

/** How often to look whether the menu that asked for an account has gone. */
const MENU_CLOSE_POLL_MS = 50;

/**
 * The state of the accounts menu. It opens from its button, or for what asked for an account,
 * and then the focus goes back there.
 */
export const useAccountMenu = () => {
  const [isOpen, setIsOpen] = createSignal(false);

  // Plain variables: read by the handlers alone, and they outlive the request.
  let returnTo: (() => HTMLElement | undefined) | undefined;
  let isShown = false;
  let isDismissedOutside = false;
  let afterClose: (() => void) | undefined;
  // Apart: the end of the request stops the waiting, never the dialog that follows the menu.
  let pollTimer: ReturnType<typeof setTimeout> | undefined;
  let afterCloseTimer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;

  const show = (value: boolean) => {
    isShown = value;

    if (value) {
      isDismissedOutside = false;
    }

    setIsOpen(value);
  };

  const stopWaiting = () => {
    clearTimeout(pollTimer);
    cancelAnimationFrame(frame);
  };

  const openFor = (request: AccountRequest) => {
    // A menu it was asked from takes the focus back as it goes, and that would close this one.
    if (document.querySelector('[role=menu]')) {
      pollTimer = setTimeout(() => openFor(request), MENU_CLOSE_POLL_MS);
      return;
    }

    // Without an exit animation the menu is gone before it gives the focus back, two frames on.
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => openNow(request));
    });
  };

  const openNow = (request: AccountRequest) => {
    // The answer may come late, over a dialog opened meanwhile.
    if (hasOpenDialog()) {
      clearAccountRequest();
      return;
    }

    const focused = document.activeElement;
    const fallback =
      focused instanceof HTMLElement && focused !== document.body
        ? focused
        : undefined;

    returnTo = () => request.returnTo() ?? fallback;
    show(true);
  };

  const unregister = registerAccountMenu();

  onCleanup(() => {
    stopWaiting();
    clearTimeout(afterCloseTimer);
    unregister();
    // The request outlives the component: a menu mounted anew must not open for an old one.
    clearAccountRequest();
  });

  createEffect(accountRequest, (request) => {
    stopWaiting();

    if (request) {
      openFor(request);
    }
  });

  const onOpenChange = (value: boolean) => {
    show(value);

    if (value) {
      returnTo = undefined;
    } else {
      clearAccountRequest();
    }
  };

  const onInteractOutside = () => {
    // The closing content still hears the focus move back.
    if (isShown) {
      isDismissedOutside = true;
    }
  };

  const onCloseAutoFocus = (event: Event) => {
    // A press or a move of the focus elsewhere keeps it there: nothing is asked to take it back.
    const target = isDismissedOutside ? undefined : returnTo?.();
    const action = afterClose;

    returnTo = undefined;
    afterClose = undefined;
    isDismissedOutside = false;

    if (target?.isConnected) {
      event.preventDefault();
      target.focus();
    }

    if (action) {
      // Once the focus is back: a dialog gives it back to where it found it.
      afterCloseTimer = setTimeout(action);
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
  const removeWithConfirmation = useRemoveAccountWithConfirmation();

  // As with a new account: the menu goes first, and the question gives the focus back to where
  // the menu left it.
  const remove = (id: Account['id']) => {
    afterClose = () => void removeWithConfirmation(id);
    onOpenChange(false);
  };

  return {
    isOpen,
    onOpenChange,
    onInteractOutside,
    onCloseAutoFocus,
    create,
    activate: (id: Account['id']) => void changeAccount(id),
    remove,
  };
};
