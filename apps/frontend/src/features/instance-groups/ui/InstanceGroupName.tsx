import type { Component } from 'solid-js';

import { CombinedTooltip, useIsOverflow } from '@/shared/ui-kit';

/** The name of a group in a menu item, told in full when it is cut. */
export const InstanceGroupName: Component<{ name: string }> = (props) => {
  const [isOverflowed, ref, updateOverflow] = useIsOverflow();

  return (
    <CombinedTooltip
      as='span'
      ref={ref}
      label={props.name}
      disableTooltip={!isOverflowed()}
      // Ahead of `pointerenter`, on which the tooltip would still be disabled.
      onPointerOver={updateOverflow}
      // Beside the menu, and gone with the pointer: not over the items above.
      placement='right'
      gutter={12}
      // A long name wraps in the room left beside the menu.
      fitViewport
      ignoreSafeArea
      class='truncate'
    >
      {props.name}
    </CombinedTooltip>
  );
};
