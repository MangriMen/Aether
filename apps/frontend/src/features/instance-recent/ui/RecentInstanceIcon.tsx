import type { Component } from 'solid-js';

import { Show } from 'solid-js';

import { InstanceIcon } from '@/features/instance';
import { cn } from '@/shared/utils';

import type { RecentInstanceState } from '../model/recentInstances';

export type RecentInstanceIconProps = {
  iconPath: string | null | undefined;
  state: RecentInstanceState | undefined;
  /** 0 to 100; `null` when nothing counts the install. */
  installPercent: number | null;
};

/** The icon of a row with the mark of what goes on with its instance. */
export const RecentInstanceIcon: Component<RecentInstanceIconProps> = (
  props,
) => (
  <span class='relative shrink-0'>
    <InstanceIcon
      class={cn(
        'size-6 rounded-sm',
        props.state === 'notInstalled' && 'opacity-50 grayscale',
      )}
      src={props.iconPath ?? undefined}
      alt=''
    />
    <Show when={props.state === 'launching' || props.state === 'running'}>
      <span
        class={cn(
          '-top-1 -right-1 size-2.5 absolute rounded-full',
          props.state === 'running' ? 'bg-success' : 'animate-pulse bg-warning',
        )}
      />
    </Show>
    <Show when={props.state === 'installing'}>
      <Show
        when={props.installPercent !== null}
        fallback={
          <span class='inset-x-0 -bottom-1 h-1 animate-pulse bg-warning absolute rounded-full' />
        }
      >
        <span class='inset-x-0 -bottom-1 h-1 bg-warning/30 absolute overflow-hidden rounded-full'>
          <span
            data-install-fill=''
            class='inset-0 bg-warning duration-small absolute transition-transform'
            style={{
              transform: `translateX(${(props.installPercent ?? 0) - 100}%)`,
            }}
          />
        </span>
      </Show>
    </Show>
  </span>
);
