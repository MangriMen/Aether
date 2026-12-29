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
  const others = omit(props as TabsListProps, 'class', 'children');
  return (
    <TabsPrimitive.List
      class={cn(
        `
          h-10 gap-0.5 rounded-lg bg-accent/control p-1 text-muted-foreground
          relative inline-flex items-center justify-center
          data-[orientation=vertical]:h-full
          data-[orientation=vertical]:flex-col
          data-[orientation=vertical]:items-stretch
          data-[orientation=vertical]:gap-1
          data-[orientation=vertical]:bg-transparent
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
          ring-offset-background
          focus-visible:ring-ring
          enabled:hover:text-foreground
          data-selected:text-foreground
          rounded-md px-3 py-1.5 text-sm font-medium
          relative inline-flex items-center justify-center whitespace-nowrap
          data-[orientation=horizontal]:h-8
          data-[orientation=vertical]:py-2
          data-[orientation=vertical]:font-normal
          data-[orientation=vertical]:text-foreground
          data-[orientation=vertical]:enabled:hover:bg-accent/control
          data-[orientation=vertical]:data-selected:not-hover:bg-accent/hover
          transition-colors duration-color
          data-[orientation=vertical]:transition-none
          focus-visible:ring-2 focus-visible:outline-none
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
          ring-offset-background
          focus-visible:ring-ring
          rounded-sm
          data-[orientation=horizontal]:mt-2
          data-[orientation=vertical]:ml-2
          focus-visible:ring-2 focus-visible:ring-offset-0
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
