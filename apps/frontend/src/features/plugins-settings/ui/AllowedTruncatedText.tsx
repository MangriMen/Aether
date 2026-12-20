import type { ComponentProps } from '@solidjs/web';

import { type Component, omit } from 'solid-js';

import { useIsOverflow, CombinedTooltip } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type AllowedTruncatedTextProps = ComponentProps<'span'> & {
  value?: string;
  tooltipPrefix?: string;
};

export const AllowedTruncatedText: Component<AllowedTruncatedTextProps> = (
  props,
) => {
  const others = omit(props, 'value', 'tooltipPrefix', 'class');

  const [isOverflowed, ref, updateOverflow] = useIsOverflow();

  return (
    <CombinedTooltip
      as='span'
      ref={ref}
      label={
        props.tooltipPrefix
          ? `${props.tooltipPrefix}: ${props.value ?? ''}`
          : props.value
      }
      onPointerEnter={updateOverflow}
      disableTooltip={!isOverflowed()}
      class={cn('min-w-0 truncate', props.class)}
      {...others}
    >
      {props.value}
    </CombinedTooltip>
  );
};
