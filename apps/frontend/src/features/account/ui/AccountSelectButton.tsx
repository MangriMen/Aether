import type { Component } from 'solid-js';

import IconMdiAccount from '~icons/mdi/account';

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

import { useChangeAccount, useLogout } from '../api/accountQueries';
import { AccountsMenu } from './AccountsMenu';
import { CreateOfflineAccountDialog } from './CreateOfflineAccountDialog';

export type AccountSelectButtonProps = IconButtonProps;

export const AccountSelectButton: Component<AccountSelectButtonProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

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
            as={IconButton}
            variant='ghost'
            size='lg'
            icon={IconMdiAccount}
            {...props}
            {...triggerProps}
          />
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
