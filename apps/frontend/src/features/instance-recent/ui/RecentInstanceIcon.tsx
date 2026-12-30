import type { Component } from 'solid-js';

import { Show } from 'solid-js';

import {
  getInstanceIconProps,
  InstanceIcon,
  type Instance,
  type InstanceState,
} from '@/features/instance';
import { cn } from '@/shared/utils';

export type RecentInstanceIconProps = {
  instance: Instance;
  state: InstanceState | undefined;
  /** 0 to 100; `null` when nothing counts the install. */
  installPercent: number | null;
};

/** The icon of a row with the mark of what goes on with its instance. */
export const RecentInstanceIcon: Component<RecentInstanceIconProps> = (
  props,
) => (
  <span class='relative shrink-0'>
    <InstanceIcon
      data-flight='picture'
      class={cn('size-6 rounded-sm', {
        // The cube of an instance that is not installed says so itself.
        'opacity-50 grayscale':
          props.state === 'notInstalled' && Boolean(props.instance.iconPath),
      })}
      {...getInstanceIconProps(props.instance)}
      alt=''
    />
    <Show when={props.state === 'launching' || props.state === 'running'}>
      <span
        class={cn('-top-1 -right-1 size-2.5 absolute rounded-full', {
          'bg-success': props.state === 'running',
          'animate-pulse bg-warning': props.state !== 'running',
        })}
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
