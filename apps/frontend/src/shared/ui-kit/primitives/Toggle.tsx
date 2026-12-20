import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';
import type { VariantProps } from 'class-variance-authority';

import * as ToggleButtonPrimitive from '@kobalte/core/toggle-button';
import { cva } from 'class-variance-authority';
import { omit } from 'solid-js';

import { cn } from '@/shared/utils';

const toggleVariants = cva(
  `
    rounded-md text-sm font-medium ring-offset-background
    focus-visible:ring-ring
    inline-flex items-center justify-center transition-colors
    focus-visible:ring-2 focus-visible:ring-offset-0 focus-visible:outline-none
    disabled:pointer-events-none disabled:opacity-50
  `,
  {
    variants: {
      variant: {
        default: 'bg-transparent',
        outline: 'border-input shadow-sm border bg-transparent',
      },
      size: {
        default: 'h-9 px-3',
        sm: 'h-8 px-2',
        lg: 'h-10 px-3',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

type ToggleButtonRootProps<T extends ValidComponent = 'button'> =
  ToggleButtonPrimitive.ToggleButtonRootProps<T> &
    VariantProps<typeof toggleVariants> & { class?: string | undefined };

const Toggle = <T extends ValidComponent = 'button'>(
  props: PolymorphicProps<T, ToggleButtonRootProps<T>>,
) => {
  const others = omit(
    props as ToggleButtonRootProps,
    'class',
    'variant',
    'size',
  );
  return (
    <ToggleButtonPrimitive.Root
      class={cn(
        toggleVariants({ variant: props.variant, size: props.size }),
        props.class,
      )}
      {...others}
    />
  );
};

export type { ToggleButtonRootProps as ToggleProps };
export { toggleVariants, Toggle };
