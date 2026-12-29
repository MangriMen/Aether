import type { JSX } from '@solidjs/web';

import { type Component } from 'solid-js';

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
        sidebarItemClass,
        // Its border takes a pixel of the padding, and the icons are in one column.
        props.variant === 'secondary' && 'px-[7px]',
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
      {/* Visibility turns off only when its transition ends: the name is there
          until the edge of the narrowing list has covered it. */}
      <span
        class={cn(
          'min-w-0 duration-small overflow-hidden text-sm transition-[visibility]',
          !sidebar.isExpanded() && 'invisible',
        )}
      >
        {props.text ?? props.label}
      </span>
    </CombinedTooltip>
  );
};
