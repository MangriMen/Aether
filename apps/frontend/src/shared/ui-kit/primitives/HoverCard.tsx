import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent, JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import * as HoverCardPrimitive from '@kobalte/core/hover-card';
import { omit } from 'solid-js';

import { cn } from '@/shared/utils';

import { Glide } from './Glide';

const HoverCardTrigger = HoverCardPrimitive.Trigger;

const HoverCard: Component<HoverCardPrimitive.HoverCardRootProps> = (props) => {
  return <HoverCardPrimitive.Root gutter={4} {...props} />;
};

type HoverCardContentProps<T extends ValidComponent = 'div'> =
  HoverCardPrimitive.HoverCardContentProps<T> & {
    class?: string | undefined;
    children?: JSX.Element;
  };

const HoverCardContent = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, HoverCardContentProps<T>>,
) => {
  const others = omit(props as HoverCardContentProps, 'class', 'children');
  return (
    <HoverCardPrimitive.Portal>
      <HoverCardPrimitive.Content
        class={cn(
          `
            rounded-md bg-popover p-3 text-popover-foreground shadow-md
            animate-in fade-in-0 zoom-in-95 z-50
            origin-(--kb-hovercard-content-transform-origin) border outline-none
          `,
          // Kept until its animations end, it would trail behind the next one.
          'data-closed:hidden',
          props.class,
        )}
        {...others}
      >
        {(props as HoverCardContentProps).children}
        <Glide group='card' />
      </HoverCardPrimitive.Content>
    </HoverCardPrimitive.Portal>
  );
};

export { HoverCard, HoverCardTrigger, HoverCardContent };
