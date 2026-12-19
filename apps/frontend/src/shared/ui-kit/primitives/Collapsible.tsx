import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';

import * as CollapsiblePrimitive from '@kobalte/core/collapsible';
import { splitProps } from 'solid-js';

import { cn } from '@/shared/utils';

const Collapsible = CollapsiblePrimitive.Root;

const CollapsibleTrigger = CollapsiblePrimitive.Trigger;

type CollapsibleContentProps<T extends ValidComponent = 'div'> =
  CollapsiblePrimitive.CollapsibleContentProps<T> & {
    class?: string | undefined;
  };

const CollapsibleContent = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, CollapsibleContentProps<T>>,
) => {
  const [local, others] = splitProps(props as CollapsibleContentProps, [
    'class',
  ]);
  return (
    <CollapsiblePrimitive.Content
      class={cn(
        `
          animate-slide-up
          data-expanded:animate-slide-down
          overflow-hidden
        `,
        local.class,
      )}
      {...others}
    />
  );
};

export type { CollapsibleContentProps };
export { Collapsible, CollapsibleTrigger, CollapsibleContent };
