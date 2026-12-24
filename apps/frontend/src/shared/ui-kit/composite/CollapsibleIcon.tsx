import IconMdiChevronDown from '~icons/mdi/chevron-down';
import { type Component, omit } from 'solid-js';

import { cn } from '@/shared/utils';

import { IconButton, type IconButtonProps } from '../primitives/IconButton';

export type CollapsibleIconProps = IconButtonProps & {
  open?: boolean;
};

export const CollapsibleIcon: Component<CollapsibleIconProps> = (props) => {
  const others = omit(props, 'open', 'class');

  return (
    <IconButton
      variant='ghost'
      class={props.class}
      icon={() => (
        <IconMdiChevronDown
          class={cn('rotate-0 transition-transform', {
            '-rotate-180': props.open,
          })}
        />
      )}
      {...others}
    />
  );
};
