import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { JSX, ValidComponent } from '@solidjs/web';
import type { VariantProps } from 'class-variance-authority';
import type { Component } from 'solid-js';

import * as ProgressPrimitive from '@kobalte/core/progress';
import { cva } from 'class-variance-authority';
import { omit } from 'solid-js';

import { cn } from '@/shared/utils';

import { Label } from './Label';

const progressVariants = cva('', {
  variants: {
    variant: {
      default: 'bg-primary',
      error: 'bg-error',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

type ProgressRootProps<T extends ValidComponent = 'div'> =
  ProgressPrimitive.ProgressRootProps<T> &
    VariantProps<typeof progressVariants> & { children?: JSX.Element };

const Progress = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, ProgressRootProps<T>>,
) => {
  const others = omit(props as ProgressRootProps, 'variant', 'children');
  return (
    <ProgressPrimitive.Root {...others}>
      {props.children}
      <ProgressPrimitive.Track
        class='
          h-2 bg-secondary/secondary relative w-full overflow-hidden
          rounded-full
        '
      >
        <ProgressPrimitive.Fill
          class={cn(
            progressVariants({ variant: props.variant }),
            'h-full w-(--kb-progress-fill-width) flex-1 rounded-full transition-all',
            // An unknown size: stripes, not a length that would say how far it is. They stay
            // when the animations are off.
            'data-indeterminate:w-full data-indeterminate:animate-pulse data-indeterminate:mask-[repeating-linear-gradient(-45deg,black_0_6px,transparent_6px_12px)]',
          )}
        />
      </ProgressPrimitive.Track>
    </ProgressPrimitive.Root>
  );
};

const ProgressLabel: Component<ProgressPrimitive.ProgressLabelProps> = (
  props,
) => {
  return <ProgressPrimitive.Label as={Label} {...props} />;
};

const ProgressValueLabel: Component<
  ProgressPrimitive.ProgressValueLabelProps
> = (props) => {
  return <ProgressPrimitive.ValueLabel as={Label} {...props} />;
};

export { Progress, ProgressLabel, ProgressValueLabel };
