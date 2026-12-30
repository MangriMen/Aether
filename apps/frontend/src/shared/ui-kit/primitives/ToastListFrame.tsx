import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { cn } from '@/shared/utils';

export type ToastListFrameProps = JSX.HTMLAttributes<HTMLDivElement> & {
  /** Shown above the toasts, inside the list: its timers wait while they are used too. */
  controls?: JSX.Element;
  scrollRef?: (el: HTMLDivElement) => void;
  expanded?: boolean;
};

/** The list Kobalte draws the toasts into: the controls, then the toasts, which may scroll. */
export const ToastListFrame: Component<ToastListFrameProps> = (props) => {
  const others = omit(props, 'children', 'controls', 'scrollRef', 'expanded');

  return (
    <div {...others}>
      {props.controls}
      {/* Reversed: the toasts are placed and scrolled from the bottom, so one added above moves
          none of them, also in a list that scrolls. */}
      <div
        ref={(el) => props.scrollRef?.(el)}
        class={cn(
          `
            min-h-0 gap-2 rounded-xl px-4 pt-1 pb-4
            group-focus-visible/toasts:ring-ring
            group-focus-visible/toasts:ring-2
            group-focus-visible/toasts:ring-inset
            flex flex-col-reverse overflow-x-hidden overflow-y-auto
          `,
          { 'pointer-events-auto': props.expanded },
        )}
      >
        {props.children}
      </div>
    </div>
  );
};
