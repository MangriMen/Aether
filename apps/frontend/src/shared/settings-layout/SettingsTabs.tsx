import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';

import type {
  TabsContentProps,
  TabsListProps,
  TabsTriggerProps,
} from '@/shared/ui-kit';

import { TabsContent, TabsList, TabsTrigger } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export const SettingsTabsList = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, TabsListProps<T>>,
) => (
  <TabsList
    {...props}
    // Scrolls by itself: the tabs stay in reach in a low window.
    class={cn(
      `
        min-h-0 min-w-40 gap-0.5 p-0
        justify-start overflow-y-auto
      `,
      props.class,
    )}
  />
);

export const SettingsTabsTrigger = <T extends ValidComponent = 'button'>(
  props: PolymorphicProps<T, TabsTriggerProps<T>>,
) => (
  <TabsTrigger
    {...props}
    class={cn('gap-2 h-auto w-full shrink-0 justify-start', props.class)}
  />
);

export const SettingsTabsContent = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, TabsContentProps<T>>,
) => (
  <TabsContent
    {...props}
    class={cn(
      `
        min-w-0 pl-4 ease-custom-expo animate-in fade-in slide-in-from-bottom-12
        duration-small flex-1 overflow-y-auto
        data-[orientation=vertical]:mx-auto
      `,
      props.class,
    )}
  />
);
