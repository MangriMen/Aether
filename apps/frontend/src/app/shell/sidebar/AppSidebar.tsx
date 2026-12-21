import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { AccountsMenu, useAccounts } from '@/features/account';
import { loadedData } from '@/shared/query';
import { Separator } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { AccountSelectButtonProps } from './AccountSelectButton';
import type { CreateInstanceButtonProps } from './CreateInstanceButton';
import type { SidebarProps } from './Sidebar';

import { AccountSelectButton } from './AccountSelectButton';
import { ContentButton } from './ContentButton';
import CreateInstanceButton from './CreateInstanceButton';
import HomeButton from './HomeButton';
import SettingsButton from './SettingsButton';
import { Sidebar } from './Sidebar';

export type AppSidebarProps = SidebarProps &
  Pick<CreateInstanceButtonProps, 'createInstanceDialog'> &
  Pick<AccountSelectButtonProps, 'createOfflineAccountDialog'>;

export const AppSidebar: Component<AppSidebarProps> = (props) => {
  const others = omit(
    props,
    'createInstanceDialog',
    'createOfflineAccountDialog',
    'class',
  );

  const accounts = useAccounts();

  return (
    <Sidebar
      class={cn('pr-1 pb-4 pl-4 justify-between pt-px', props.class)}
      {...others}
    >
      <div class='gap-2 flex flex-col items-center'>
        <HomeButton />
        <ContentButton />
        <Separator />
        <CreateInstanceButton
          createInstanceDialog={props.createInstanceDialog}
        />
      </div>
      <div class='gap-2 flex flex-col items-center'>
        <AccountSelectButton
          accounts={loadedData(accounts) ?? []}
          accountsMenu={AccountsMenu}
          createOfflineAccountDialog={props.createOfflineAccountDialog}
        />
        <SettingsButton />
      </div>
    </Sidebar>
  );
};
