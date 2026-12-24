import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { AccountsMenu } from '@/features/account';
import { Separator } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { AccountSelectButton } from './AccountSelectButton';
import { ContentButton } from './ContentButton';
import { CreateInstanceButton } from './CreateInstanceButton';
import { HomeButton } from './HomeButton';
import { SettingsButton } from './SettingsButton';

export type AppSidebarProps = ComponentProps<'div'>;

export const AppSidebar: Component<AppSidebarProps> = (props) => {
  const others = omit(props, 'class', 'children');

  return (
    <div
      class={cn(
        'flex flex-col items-center justify-between pt-px pr-1 pb-4 pl-4',
        props.class,
      )}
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
    </div>
  );
};
