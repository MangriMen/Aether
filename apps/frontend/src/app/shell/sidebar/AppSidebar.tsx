import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { AccountsMenu } from '@/features/account';
import { Separator } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { SidebarProps } from './Sidebar';

import { AccountSelectButton } from './AccountSelectButton';
import { ContentButton } from './ContentButton';
import CreateInstanceButton from './CreateInstanceButton';
import HomeButton from './HomeButton';
import SettingsButton from './SettingsButton';
import { Sidebar } from './Sidebar';

export type AppSidebarProps = SidebarProps;

export const AppSidebar: Component<AppSidebarProps> = (props) => {
  const others = omit(props, 'class');

  return (
    <Sidebar
      class={cn('pr-1 pb-4 pl-4 justify-between pt-px', props.class)}
      {...others}
    >
      <div class='gap-2 flex flex-col items-center'>
        <HomeButton />
        <ContentButton />
        <Separator />
        <CreateInstanceButton />
      </div>
      <div class='gap-2 flex flex-col items-center'>
        <AccountSelectButton accountsMenu={AccountsMenu} />
        <SettingsButton />
      </div>
    </Sidebar>
  );
};
