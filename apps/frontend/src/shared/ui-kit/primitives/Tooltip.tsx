import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent, JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import * as TooltipPrimitive from '@kobalte/core/tooltip';
import { omit } from 'solid-js';

import { cn } from '@/shared/utils';

import { isReturningFocus } from '../lib/focusReturn';
import { Glide } from './Glide';

type TooltipTriggerProps<T extends ValidComponent = 'button'> =
  TooltipPrimitive.TooltipTriggerProps<T>;

const TooltipTrigger = <T extends ValidComponent = 'button'>(
  props: PolymorphicProps<T, TooltipTriggerProps<T>>,
) => {
  const element = props as TooltipTriggerProps &
    JSX.HTMLAttributes<HTMLButtonElement>;
  const others = omit(element, 'onFocus');

  const handleFocus: JSX.EventHandler<HTMLButtonElement, FocusEvent> = (e) => {
    // Kobalte opens on any focus. A focus event cannot be cancelled, and the flag is the
    // one thing its trigger asks about.
    if (isReturningFocus()) {
      Object.defineProperty(e, 'defaultPrevented', { value: true });
    }

    const { onFocus } = element;

    if (typeof onFocus === 'function') {
      onFocus(e);
    }
  };

  return <TooltipPrimitive.Trigger onFocus={handleFocus} {...others} />;
};

type TooltipRootProps = TooltipPrimitive.TooltipRootProps;

const Tooltip: Component<TooltipPrimitive.TooltipRootProps> = (props) => {
  return <TooltipPrimitive.Root gutter={4} {...props} />;
};

type TooltipContentProps<T extends ValidComponent = 'div'> =
  TooltipPrimitive.TooltipContentProps<T> & {
    class?: string | undefined;
    children?: JSX.Element;
  };

const TooltipContent = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, TooltipContentProps<T>>,
) => {
  const others = omit(props as TooltipContentProps, 'class', 'children');
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        class={cn(
          `
            rounded-md bg-popover px-3 py-1.5 text-sm text-popover-foreground
            shadow-md animate-in fade-in-0 zoom-in-95 z-50
            origin-(--kb-popover-content-transform-origin) overflow-hidden
            border
          `,
          // Kept until its animations end, it would trail behind the next one.
          'data-closed:hidden',
          props.class,
        )}
        {...others}
      >
        {(props as TooltipContentProps).children}
        <Glide group='tooltip' />
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  );
};

export type { TooltipRootProps, TooltipTriggerProps, TooltipContentProps };

export { Tooltip, TooltipTrigger, TooltipContent };
