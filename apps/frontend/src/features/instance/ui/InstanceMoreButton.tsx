import type { Component } from 'solid-js';

import IconMdiDotsHorizontal from '~icons/mdi/dots-horizontal';
import { omit } from 'solid-js';

import {
  CombinedTooltip,
  DropdownMenuTrigger,
  IconButton,
  type CombinedTooltipProps,
  type IconButtonProps,
} from '@/shared/ui-kit';

import { InstanceMenu, type InstanceMenuProps } from './InstanceMenu';

export type InstanceMoreButtonProps = Omit<InstanceMenuProps, 'isDropdown'> & {
  label: CombinedTooltipProps['label'];
  buttonProps?: Pick<IconButtonProps, 'variant' | 'size' | 'class'> &
    Record<`data-${string}`, string>;
};

/** The button with the menu of an instance. */
export const InstanceMoreButton: Component<InstanceMoreButtonProps> = (
  props,
) => {
  const menuProps = omit(props, 'label', 'buttonProps');

  return (
    <InstanceMenu isDropdown {...menuProps}>
      {/* A function: both the trigger and the tooltip take `as`. */}
      <DropdownMenuTrigger
        as={(triggerProps: object) => (
          <CombinedTooltip
            {...triggerProps}
            {...props.buttonProps}
            label={props.label}
            as={IconButton}
            icon={IconMdiDotsHorizontal}
          />
        )}
      />
    </InstanceMenu>
  );
};
