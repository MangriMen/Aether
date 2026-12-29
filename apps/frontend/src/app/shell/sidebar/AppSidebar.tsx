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

  // At the start, not centered: the icons must not move while the width changes.
  const groupClass = () =>
    cn(
      'gap-2 flex flex-col',
      sidebar.isExpanded() ? 'items-stretch' : 'items-start',
    );

  // Over the page it comes and goes at once: its backing would not outlast a slide.
  const widthTransition = () =>
    !sidebar.isNarrow() && 'duration-small transition-[width]';

  return (
    // Keeps its place in the row: over the page, the list is wider than what it holds here.
    <div
      class={cn(
        'relative shrink-0',
        widthTransition(),
        isBeside() ? 'w-60' : 'w-15',
        props.class,
      )}
      {...others}
    >
      <nav
        id={SIDEBAR_ID}
        aria-label={t('navigation.sidebar')}
        class={cn(
          // No clipping: the focus ring of the first button reaches over the top.
          'inset-y-0 left-0 pt-px pr-1 pb-4 pl-4 absolute flex flex-col justify-between',
          widthTransition(),
          sidebar.isExpanded() ? 'w-60 pr-3' : 'w-15',
          sidebar.isOverlay() &&
            'bg-popover rounded-r-lg z-40 border shadow-lg',
        )}
      >
        <div class={groupClass()}>
          <HomeButton />
          <ContentButton />
          <Separator />
          <CreateInstanceButton />
        </div>
        <div class={groupClass()}>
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
