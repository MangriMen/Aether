import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';
import type { Component } from 'solid-js';

import * as TooltipPrimitive from '@kobalte/core/tooltip';
import { splitProps } from 'solid-js';

import { cn } from '@/shared/utils';

type TooltipTriggerProps<T extends ValidComponent = 'button'> =
  TooltipPrimitive.TooltipTriggerProps<T>;

const TooltipTrigger = TooltipPrimitive.Trigger;

type TooltipRootProps = TooltipPrimitive.TooltipRootProps;

const Tooltip: Component<TooltipPrimitive.TooltipRootProps> = (props) => {
  return <TooltipPrimitive.Root gutter={4} {...props} />;
};

type TooltipContentProps<T extends ValidComponent = 'div'> =
  TooltipPrimitive.TooltipContentProps<T> & { class?: string | undefined };

const TooltipContent = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, TooltipContentProps<T>>,
) => {
  const [local, others] = splitProps(props as TooltipContentProps, ['class']);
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
          local.class,
        )}
        {...others}
      />
    </TooltipPrimitive.Portal>
  );
};

export type { TooltipRootProps, TooltipTriggerProps, TooltipContentProps };

export { Tooltip, TooltipTrigger, TooltipContent };
