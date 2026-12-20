import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { cn } from '@/shared/utils';

export type SidebarProps = ComponentProps<'div'>;

export const Sidebar: Component<SidebarProps> = (props) => {
  const others = omit(props as SidebarProps, 'class', 'children');

  return (
    <div
      class={cn('px-2 pb-2 flex flex-col items-center', props.class)}
      {...others}
    >
      {props.children}
    </div>
  );
};
