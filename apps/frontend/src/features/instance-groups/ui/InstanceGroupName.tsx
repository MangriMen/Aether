import type { Component } from 'solid-js';

import { CombinedTooltip, useTextOverflow } from '@/shared/ui-kit';

/** The name of a group in a menu item, told in full when it is cut. */
export const InstanceGroupName: Component<{ name: string }> = (props) => {
  const [isOverflowed, ref] = useTextOverflow(() => props.name);

  return (
    <CombinedTooltip
      as='span'
      ref={ref}
      label={props.name}
      disableTooltip={!isOverflowed()}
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
