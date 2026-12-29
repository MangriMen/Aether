import type { JSX } from '@solidjs/web';

import { Show, type Component } from 'solid-js';

import type { IconButtonProps } from '@/shared/ui-kit';

import { CombinedTooltip, IconButton } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { sidebarItemClass } from './sidebarItemClass';
import { useSidebar } from './SidebarProvider';

export type SidebarButtonProps = {
  /** What `t` returns. */
  label: string | undefined;
  /** The name shown beside the icon when the sidebar is expanded; `label` when absent. */
  text?: string;
  variant?: IconButtonProps['variant'];
  /** The page this button leads to is the one shown. */
  isCurrent?: boolean;
  onClick: () => void;
  /** The icon, and whatever is drawn over it. */
  children: JSX.Element;
};

export const SidebarButton: Component<SidebarButtonProps> = (props) => {
  const sidebar = useSidebar();

  return (
    <CombinedTooltip
      label={props.label}
      placement='right'
      disableTooltip={sidebar.isExpanded()}
      as={IconButton}
      class={cn(
        sidebarItemClass(sidebar.isExpanded()),
        props.isCurrent &&
          `
            bg-selected
            before:-left-2 before:bg-indicator before:h-4 before:w-[3px]
            before:absolute before:top-1/2 before:-translate-y-1/2
            before:rounded-full
          `,
      )}
      variant={props.variant ?? 'ghost'}
      size='lg'
      aria-label={props.label}
      aria-current={props.isCurrent ? 'page' : undefined}
      // Also for the page already shown, which is no navigation.
      onClick={() => {
        sidebar.dismiss();
        props.onClick();
      }}
    >
      {props.children}
      <Show when={sidebar.isExpanded()}>
        <span class='min-w-0 truncate text-sm'>
          {props.text ?? props.label}
        </span>
      </Show>
    </CombinedTooltip>
  );
};
