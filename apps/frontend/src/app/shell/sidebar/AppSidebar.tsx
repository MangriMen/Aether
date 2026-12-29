import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { AccountSelectButton } from '@/features/account';
import { useTranslation } from '@/shared/i18n';
import { Separator } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { ContentButton } from './ContentButton';
import { CreateInstanceButton } from './CreateInstanceButton';
import { HomeButton } from './HomeButton';
import { SettingsButton } from './SettingsButton';
import { sidebarItemClass } from './sidebarItemClass';
import { SIDEBAR_ID, useSidebar } from './SidebarProvider';

export type AppSidebarProps = ComponentProps<'div'>;

export const AppSidebar: Component<AppSidebarProps> = (props) => {
  const others = omit(props, 'class', 'children');

  const [{ t }] = useTranslation();
  const sidebar = useSidebar();

  const isBeside = () => sidebar.isExpanded() && !sidebar.isOverlay();

  return (
    // Keeps its place in the row: over the page, the list is wider than what it holds here.
    <div
      class={cn(
        'duration-small relative shrink-0 transition-[width]',
        isBeside() ? 'w-60' : 'w-15',
        props.class,
      )}
      {...others}
    >
      <nav
        id={SIDEBAR_ID}
        aria-label={t('navigation.sidebar')}
        class={cn(
          `
            duration-small inset-y-0 left-0 pt-px pr-1 pb-4 pl-4 absolute flex
            flex-col justify-between overflow-x-hidden overflow-y-auto
            transition-[width]
          `,
          sidebar.isExpanded() ? 'w-60' : 'w-15',
          sidebar.isExpanded() && 'pr-3',
          sidebar.isOverlay() &&
            'bg-popover rounded-r-lg z-40 border shadow-lg',
        )}
      >
        <div
          class={cn(
            'gap-2 flex flex-col',
            sidebar.isExpanded() ? 'items-stretch' : 'items-center',
          )}
        >
          <HomeButton />
          <ContentButton />
          <Separator />
          <CreateInstanceButton />
        </div>
        <div
          class={cn(
            'gap-2 flex flex-col',
            sidebar.isExpanded() ? 'items-stretch' : 'items-center',
          )}
        >
          <AccountSelectButton
            class={sidebarItemClass(sidebar.isExpanded())}
            showName={sidebar.isExpanded()}
          />
          <SettingsButton />
        </div>
      </nav>
    </div>
  );
};
