import type { Component } from 'solid-js';

import IconMdiChevronDown from '~icons/mdi/chevron-down';
import IconMdiChevronRight from '~icons/mdi/chevron-right';
import { flush } from 'solid-js';

import { CombinedTooltip, useIsOverflow } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { GROUP_HEADING_ATTRIBUTE } from '../lib/useGroupActions';

export type InstanceGroupHeadingProps = {
  groupKey: string;
  title: string | undefined;
  count: number;
  isCollapsed: boolean;
  /** Everything found is to be seen: nothing is collapsed, and nothing can be. */
  isLocked: boolean;
  onToggle: () => void;
};

/** The name of a group, which collapses and opens it. */
export const InstanceGroupHeading: Component<InstanceGroupHeadingProps> = (
  props,
) => {
  const [isOverflowed, nameRef, updateOverflow] = useIsOverflow();

  return (
    <h3 class='min-w-0 text-sm font-semibold'>
      <CombinedTooltip
        as='button'
        type='button'
        label={props.title}
        disableTooltip={!isOverflowed()}
        // Ahead of `pointerenter`, on which the tooltip would still be disabled.
        onPointerOver={updateOverflow}
        // The tooltip asks right away whether it is off.
        onFocus={() => {
          updateOverflow();
          flush();
        }}
        {...{ [GROUP_HEADING_ATTRIBUTE]: props.groupKey }}
        aria-expanded={props.isCollapsed ? 'false' : 'true'}
        // Not `disabled`: the focus still comes here from a group that is removed.
        aria-disabled={props.isLocked ? 'true' : undefined}
        onClick={() => !props.isLocked && props.onToggle()}
        class={cn(
          `
            min-h-8 gap-1 rounded-sm pr-2 pl-1 flex max-w-full items-center
            focus-visible:ring-ring focus-visible:ring-2
            focus-visible:outline-none focus-visible:ring-inset
          `,
          {
            'hover:bg-accent/hover active:bg-accent/active': !props.isLocked,
            'cursor-default': props.isLocked,
          },
        )}
      >
        <span
          aria-hidden='true'
          // Keeps its room: the names are not to jump while a search is typed.
          class={cn('shrink-0', { invisible: props.isLocked })}
        >
          {props.isCollapsed ? <IconMdiChevronRight /> : <IconMdiChevronDown />}
        </span>
        <span class='min-w-0 gap-1.5 flex items-baseline'>
          <span ref={nameRef} class='truncate'>
            {props.title}
          </span>
          <span class='text-muted-foreground font-normal shrink-0'>
            {props.count}
          </span>
        </span>
      </CombinedTooltip>
    </h3>
  );
};
