import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import type { IconButtonProps } from '@/shared/ui-kit';

import { CombinedTooltip, IconButton } from '@/shared/ui-kit';

export type SidebarButtonProps = {
  /** What `t` returns. */
  label: string | undefined;
  variant?: IconButtonProps['variant'];
  onClick: () => void;
  /** The icon, and whatever is drawn over it. */
  children: JSX.Element;
};

export const SidebarButton: Component<SidebarButtonProps> = (props) => {
  return (
    <CombinedTooltip
      label={props.label}
      placement='right'
      as={IconButton}
      class='relative'
      variant={props.variant ?? 'ghost'}
      size='lg'
      onClick={props.onClick}
    >
      {props.children}
    </CombinedTooltip>
  );
};
