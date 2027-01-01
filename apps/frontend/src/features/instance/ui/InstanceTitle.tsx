import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { useIsOverflow, CombinedTooltip } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type InstanceTitleProps = ComponentProps<'div'> & {
  name?: string;
  loader?: string;
  gameVersion?: string;
  /** In a row the name and the line under it are two columns of the row. */
  isRow?: boolean;
  /** Keeps the loader and the version together, at the start of their line. */
  isCompact?: boolean;
};

export const InstanceTitle: Component<InstanceTitleProps> = (props) => {
  const others = omit(
    props,
    'name',
    'loader',
    'gameVersion',
    'isRow',
    'isCompact',
    'class',
  );

  const [isOverflowed, ref, updateOverflow] = useIsOverflow();

  return (
    <div
      class={cn('flex flex-col', props.class, { contents: props.isRow })}
      {...others}
    >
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
        class={cn('text-sm text-muted-foreground inline-flex justify-between', {
          'justify-start gap-2': props.isRow || props.isCompact,
        })}
      >
        <span>{props.loader}</span>
        <span>{props.gameVersion}</span>
      </div>
    </div>
  );
};
