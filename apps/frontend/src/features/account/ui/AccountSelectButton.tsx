import type { Component } from 'solid-js';

import IconMdiAccount from '~icons/mdi/account';
import { Errored, Loading, Show, omit } from 'solid-js';

import type { CombinedTooltipProps, IconButtonProps } from '@/shared/ui-kit';

import { showDialog } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';
import {
  CombinedTooltip,
  IconButton,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/ui-kit';

import type { Account, AccountType } from '../model/account';

import {
  useAccounts,
  useChangeAccount,
  useLogout,
} from '../api/accountQueries';
import { AccountsMenu } from './AccountsMenu';
import { CreateOfflineAccountDialog } from './CreateOfflineAccountDialog';

export type AccountSelectButtonProps = IconButtonProps & {
  /** Writes the name of the active account beside the icon. */
  showName?: boolean;
};

/** Reads the accounts: it suspends, and the label stands in until then. */
const ActiveAccountName: Component<{ fallback: string | undefined }> = (
  props,
) => {
  const accounts = useAccounts();

  return (
    <>
      {accounts.data?.find((account) => account.active)?.username ??
        props.fallback}
    </>
  );
};

export const AccountSelectButton: Component<AccountSelectButtonProps> = (
  props,
) => {
  const [{ t }] = useTranslation();
  const others = omit(props, 'showName');

  const handleCreate = (type: AccountType) => {
    // Only offline accounts have a creation dialog.
    if (type === 'offline') {
      showDialog('createOfflineAccount', CreateOfflineAccountDialog);
    }
  };

  const { mutate: changeAccount } = useChangeAccount();

  const handleSelect = (id: Account['id']) => {
    void changeAccount(id);
  };

  const { mutate: logout } = useLogout();

  const handleLogout = (uuid: string) => {
    void logout(uuid);
  };

  return (
    <Popover>
      <PopoverTrigger
        as={(triggerProps: CombinedTooltipProps) => (
          <CombinedTooltip
            label={t('common.account')}
            placement='right'
            disableTooltip={props.showName}
            as={IconButton}
            variant='ghost'
            size='lg'
            {...others}
            {...triggerProps}
          >
            <IconMdiAccount />
            <Show when={props.showName}>
              <span class='min-w-0 truncate text-sm'>
                <Errored fallback={t('common.account')}>
                  <Loading fallback={t('common.account')}>
                    <ActiveAccountName fallback={t('common.account')} />
                  </Loading>
                </Errored>
              </span>
            </Show>
          </CombinedTooltip>
        )}
      />
      <PopoverContent class='p-0 w-max'>
        <AccountsMenu
          onCreate={handleCreate}
          onActivate={handleSelect}
          onLogout={handleLogout}
        />
      </PopoverContent>
    </Popover>
  );
};
