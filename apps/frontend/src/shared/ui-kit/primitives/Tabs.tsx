import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { JSX, ValidComponent } from '@solidjs/web';

import * as TabsPrimitive from '@kobalte/core/tabs';
import { omit } from 'solid-js';

import { cn } from '@/shared/utils';

import { TabsSelection } from './TabsSelection';

type TabsProps<T extends ValidComponent = 'div'> =
  TabsPrimitive.TabsRootProps<T> & {
    class?: string | undefined;
  };

const Tabs = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, TabsProps<T>>,
) => {
  const others = omit(props as TabsProps, 'class');
  return (
    <TabsPrimitive.Root
      class={cn('data-[orientation=vertical]:flex', props.class)}
      {...others}
    />
  );
};

type TabsListProps<T extends ValidComponent = 'div'> =
  TabsPrimitive.TabsListProps<T> & {
    class?: string | undefined;
    children?: JSX.Element;
  };

const TabsList = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, TabsListProps<T>>,
) => {
  const others = omit(props as TabsListProps, 'class', 'children', 'onKeyDown');

  const handleKeyDown: JSX.EventHandler<HTMLDivElement, KeyboardEvent> = (
    e,
  ) => {
    // Kobalte's list claims Escape to clear the selection, which tabs do not allow, and a
    // dialog around them then ignores the key. This runs before the list's own handler.
    if (e.key === 'Escape') {
      e.preventDefault = () => {};
    }

    const onKeyDown = (props as TabsListProps).onKeyDown;

    if (typeof onKeyDown === 'function') {
      onKeyDown(e);
    }
  };

  return (
    <TabsPrimitive.List
      onKeyDown={handleKeyDown}
      class={cn(
        `
          h-10 gap-1 relative inline-flex items-center justify-center
          data-[orientation=vertical]:h-full
          data-[orientation=vertical]:flex-col
          data-[orientation=vertical]:items-stretch
        `,
        props.class,
      )}
      {...others}
    >
      <TabsSelection />
      {(props as TabsListProps).children}
    </TabsPrimitive.List>
  );
};

type TabsTriggerProps<T extends ValidComponent = 'button'> =
  TabsPrimitive.TabsTriggerProps<T> & {
    class?: string | undefined;
  };

const TabsTrigger = <T extends ValidComponent = 'button'>(
  props: PolymorphicProps<T, TabsTriggerProps<T>>,
) => {
  const others = omit(props as TabsTriggerProps, 'class');
  return (
    <TabsPrimitive.Trigger
      class={cn(
        `
          focus-visible:ring-ring
          rounded-md px-3 py-1.5 text-sm font-normal text-foreground
          relative inline-flex items-center justify-center whitespace-nowrap
          enabled:active:text-muted-foreground
          data-[orientation=horizontal]:h-9
          data-[orientation=horizontal]:not-data-selected:enabled:hover:bg-accent/control
          data-[orientation=horizontal]:not-data-selected:enabled:active:bg-accent/4
          data-[orientation=vertical]:py-2
          data-[orientation=vertical]:enabled:hover:bg-accent/control
          data-[orientation=vertical]:data-selected:not-hover:bg-accent/hover
          data-[orientation=vertical]:not-data-selected:enabled:active:bg-accent/4
          focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset
          disabled:pointer-events-none disabled:opacity-50
        `,
        props.class,
      )}
      {...others}
    />
  );
};

type TabsContentProps<T extends ValidComponent = 'div'> =
  TabsPrimitive.TabsContentProps<T> & {
    class?: string | undefined;
  };

const TabsContent = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, TabsContentProps<T>>,
) => {
  const others = omit(props as TabsContentProps, 'class');
  return (
    <TabsPrimitive.Content
      class={cn(
        `
          focus-visible:ring-ring
          rounded-sm
          data-[orientation=horizontal]:mt-2
          data-[orientation=vertical]:ml-2
          focus-visible:ring-2 focus-visible:ring-inset
          focus-visible:outline-none
          data-[orientation=vertical]:grow
        `,
        props.class,
      )}
      {...others}
    />
  );
};

export type { TabsProps, TabsListProps, TabsTriggerProps, TabsContentProps };

export { Tabs, TabsList, TabsTrigger, TabsContent };
