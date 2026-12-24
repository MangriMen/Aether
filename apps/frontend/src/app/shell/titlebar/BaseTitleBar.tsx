import type { ComponentProps } from '@solidjs/web';

import { type Component, omit } from 'solid-js';

import { cn } from '@/shared/utils';

import { WindowControls } from './WindowControls';

export type BaseTitleBarProps = ComponentProps<'div'>;

export const BaseTitleBar: Component<BaseTitleBarProps> = (props) => {
  const others = omit(props, 'class', 'children');

  return (
    <div
      id='title-bar'
      class={cn(
        `
          h-titlebar inset-x-0 top-0 gap-2 pointer-events-auto fixed z-100 flex
          items-center bg-transparent select-none
        `,
        props.class,
      )}
      // Covers every control inside: a press here must not close an open dialog.
      data-ignore-outside-click
      data-tauri-drag-region
      {...others}
    >
      {props.children}
      <WindowControls class='w-30.25 min-w-30.25 ml-auto self-end pt-px pr-px' />
    </div>
  );
};
