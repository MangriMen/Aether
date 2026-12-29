import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { useIsOverflow, CombinedTooltip } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type InstanceTitleProps = ComponentProps<'div'> & {
  name?: string;
  loader?: string;
  gameVersion?: string;
  /** For the line under the name. */
  detailsClass?: string;
};

export const InstanceTitle: Component<InstanceTitleProps> = (props) => {
  const others = omit(
    props,
    'name',
    'loader',
    'gameVersion',
    'class',
    'detailsClass',
  );

  const [isOverflowed, ref, updateOverflow] = useIsOverflow();

  return (
    <div class={cn('flex flex-col', props.class)} {...others}>
      <CombinedTooltip
        label={props.name}
        as='div'
        ref={ref}
        onPointerEnter={updateOverflow}
        class='w-full truncate'
        disableTooltip={!isOverflowed()}
      >
        {props.name}
      </CombinedTooltip>
      <div
        class={cn(
          'text-sm text-muted-foreground inline-flex justify-between capitalize',
          props.detailsClass,
        )}
      >
        <span>{props.loader}</span>
        <span>{props.gameVersion}</span>
      </div>
    </div>
  );
};
