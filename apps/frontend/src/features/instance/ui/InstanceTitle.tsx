import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { splitProps } from 'solid-js';

import { useIsOverflow, CombinedTooltip } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type InstanceTitleProps = ComponentProps<'div'> & {
  name?: string;
  loader?: string;
  gameVersion?: string;
};

export const InstanceTitle: Component<InstanceTitleProps> = (props) => {
  const [local, others] = splitProps(props, [
    'name',
    'loader',
    'gameVersion',
    'class',
  ]);

  const [isOverflowed, ref, updateOverflow] = useIsOverflow();

  return (
    <div class={cn('flex flex-col', local.class)} {...others}>
      <CombinedTooltip
        label={local.name}
        as='div'
        ref={ref}
        onPointerEnter={updateOverflow}
        class='w-full truncate'
        disableTooltip={!isOverflowed()}
      >
        {local.name}
      </CombinedTooltip>
      <div
        class='
          text-sm text-muted-foreground inline-flex justify-between capitalize
        '
      >
        <span>{local.loader}</span>
        <span>{local.gameVersion}</span>
      </div>
    </div>
  );
};
