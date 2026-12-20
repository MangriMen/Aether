import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { JSX, ValidComponent } from '@solidjs/web';
import type { VariantProps } from 'class-variance-authority';

import * as ToggleGroupPrimitive from '@kobalte/core/toggle-group';
import { createContext, useContext, omit } from 'solid-js';

import { cn } from '@/shared/utils';

import { toggleVariants } from './Toggle';

const ToggleGroupContext = createContext<VariantProps<typeof toggleVariants>>({
  size: 'default',
  variant: 'default',
});

type ToggleGroupRootProps<T extends ValidComponent = 'div'> =
  ToggleGroupPrimitive.ToggleGroupRootProps<T> &
    VariantProps<typeof toggleVariants> & {
      class?: string | undefined;
      children?: JSX.Element;
    };

const ToggleGroup = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, ToggleGroupRootProps<T>>,
) => {
  const others = omit(
    props as ToggleGroupRootProps,
    'class',
    'children',
    'size',
    'variant',
  );

  return (
    <ToggleGroupPrimitive.Root
      class={cn('gap-1 flex items-center justify-center', props.class)}
      {...others}
    >
      <ToggleGroupContext.Provider
        value={{
          get size() {
            return props.size;
          },
          get variant() {
            return props.variant;
          },
        }}
      >
        {props.children}
      </ToggleGroupContext.Provider>
    </ToggleGroupPrimitive.Root>
  );
};

type ToggleGroupItemProps<T extends ValidComponent = 'button'> =
  ToggleGroupPrimitive.ToggleGroupItemProps<T> &
    VariantProps<typeof toggleVariants> & { class?: string | undefined };

const ToggleGroupItem = <T extends ValidComponent = 'button'>(
  props: PolymorphicProps<T, ToggleGroupItemProps<T>>,
) => {
  const others = omit(
    props as ToggleGroupItemProps,
    'class',
    'size',
    'variant',
  );
  const context = useContext(ToggleGroupContext);
  return (
    <ToggleGroupPrimitive.Item
      class={cn(
        toggleVariants({
          size: context.size || props.size,
          variant: context.variant || props.variant,
        }),
        `
          hover:bg-secondary/hover
          hover:text-secondary-foreground/solid-text-active
          data-pressed:bg-secondary/secondary
          data-pressed:text-accent-foreground
        `,
        props.class,
      )}
      {...others}
    />
  );
};

export type { ToggleGroupRootProps, ToggleGroupItemProps };

export { ToggleGroup, ToggleGroupItem };
