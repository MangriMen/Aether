import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { Errored, omit } from 'solid-js';

import { AccountSelectButton } from '@/features/account';
import {
  RecentInstances,
  type RecentInstancesProps,
} from '@/features/instance-recent';
import { useInstallFraction } from '@/features/progress';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import {
  SelectionStripe,
  Separator,
  useArrowNavigation,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { ContentButton } from './ContentButton';
import { CreateInstanceButton } from './CreateInstanceButton';
import { HomeButton } from './HomeButton';
import { SettingsButton } from './SettingsButton';
import { sidebarCurrentClass, sidebarItemClass } from './sidebarItemClass';
import { SIDEBAR_ID, useSidebar } from './SidebarProvider';
import { useCurrentRow } from './useCurrentRow';

export type AppSidebarProps = ComponentProps<'div'>;

/** Its own component: a failure of the progress stays inside the boundary of the list. */
const RecentWithProgress: Component<
  Omit<RecentInstancesProps, 'getInstallFraction'>
> = (props) => {
  const getInstallFraction = useInstallFraction();

  return <RecentInstances {...props} getInstallFraction={getInstallFraction} />;
};

export const AppSidebar: Component<AppSidebarProps> = (props) => {
  const others = omit(props, 'class', 'children');

  const [{ t }] = useTranslation();
  const sidebar = useSidebar();

  const { setRef, onKeyDown } = useArrowNavigation();
  const current = useCurrentRow();

  const isBeside = () => sidebar.isExpanded() && !sidebar.isOverlay();

  return (
    // Keeps its place in the row: over the page, the list is wider than what it holds here.
    <div
      role='presentation'
      ref={setRef}
      onKeyDown={onKeyDown}
      class={cn(
        'duration-small relative shrink-0 transition-[width]',
        { 'w-60': isBeside(), 'w-15': !isBeside() },
        props.class,
      )}
      {...others}
    >
      <nav
        ref={current.setList}
        id={SIDEBAR_ID}
        aria-label={t('navigation.sidebar')}
        class={cn(
          'inset-y-0 left-0 pr-1 pb-4 pl-4 z-40 absolute flex flex-col justify-between',
          'duration-small transition-[width,padding]',
          {
            'w-60 pr-3': sidebar.isExpanded(),
            'w-15': !sidebar.isExpanded(),
          },
        )}
      >
        {/* Fixed, to reach the top of the window, under the title bar: the
            layout above the list clips anything else. Visibility turns off
            only when its transition ends, so it stays under the names while
            the list narrows. */}
        <div
          aria-hidden='true'
          class={cn(
            'inset-y-0 left-0 bg-background rounded-r-xl duration-small shadow-lg -z-10 fixed border border-l-0 transition-[width,visibility]',
            {
              'w-60': sidebar.isExpanded(),
              'w-15': !sidebar.isExpanded(),
              invisible: !sidebar.isOverlay(),
            },
          )}
        />
        <div class='gap-2 flex flex-col'>
          <HomeButton />
          <ContentButton />
          <Separator />
          <CreateInstanceButton />
        </div>
        {/* Its failure leaves the rest of the sidebar, and the window. */}
        <Errored
          fallback={(err) => {
            logError(err());
            return null;
          }}
        >
          <RecentWithProgress
            isExpanded={sidebar.isExpanded()}
            onSelect={sidebar.dismiss}
            rowClass={sidebarItemClass}
            currentClass={sidebarCurrentClass}
          />
        </Errored>
        <div class='gap-2 flex flex-col'>
          <Errored
            fallback={(err) => {
              logError(err());
              return null;
            }}
          >
            <AccountSelectButton
              data-arrow-nav-item=''
              class={sidebarItemClass}
              showName={sidebar.isExpanded()}
            />
          </Errored>
          <SettingsButton />
        </div>
        <SelectionStripe
          item={current.row()}
          container={current.list()}
          revision={current.revision()}
          isVertical
        />
      </nav>
    </div>
  );
};
