import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ComponentProps, JSX, ValidComponent } from '@solidjs/web';
import type { VariantProps } from 'class-variance-authority';
import type { Component } from 'solid-js';

import * as ButtonPrimitive from '@kobalte/core/button';
import { Dynamic } from '@solidjs/web';
import { cva } from 'class-variance-authority';
import { omit } from 'solid-js';

import { cn } from '@/shared/utils';

import { createLoadingClick } from '../lib/createLoadingClick';

/**
 * The focus ring of a filled control: a double line at its edge, drawn inside so that a scrolling
 * box does not cut it. 2 px of the page's text color and, within them, 1 px of the page's
 * background: the common ring color can be too close to a fill. The inner line is the part of the
 * 3 px inset ring that the outline leaves uncovered.
 */
const FILLED_RING = `
  focus-visible:ring-0 focus-visible:outline-2 focus-visible:-outline-offset-2
  focus-visible:outline-foreground focus-visible:outline-solid
  focus-visible:inset-ring-3 focus-visible:inset-ring-background
`;

const buttonVariants = cva(
  `
    gap-1 rounded-md text-sm font-medium whitespace-nowrap
    focus-visible:ring-ring
    inline-flex items-center justify-center
    transition-[color,background-color,border-color,text-decoration-color,fill,stroke,filter,opacity,padding]
    focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset
    disabled:cursor-not-allowed disabled:opacity-50
    aria-disabled:cursor-not-allowed aria-disabled:opacity-50
  `,
  {
    variants: {
      variant: {
        default: `
          ${FILLED_RING}
          bg-primary text-primary-foreground
          enabled:hover:bg-primary/solid-hover
          enabled:active:bg-primary/solid-active
          enabled:active:text-primary-foreground/solid-text-active
        `,

        secondary: `
          bg-secondary/secondary text-secondary-foreground
          enabled:hover:bg-secondary/secondary-hover
          enabled:active:bg-secondary/secondary-active
          enabled:active:text-secondary-foreground/solid-text-active
          border
        `,

        outline: `
          enabled:hover:bg-accent/hover
          enabled:active:bg-accent/active
          border bg-transparent
        `,

        ghost: `
          text-foreground
          enabled:hover:bg-accent/hover
          enabled:active:bg-accent/active
          bg-transparent
        `,

        success: `
          ${FILLED_RING}
          bg-success text-success-foreground
          enabled:hover:bg-success/solid-hover
          enabled:active:bg-success/solid-active
          enabled:active:text-success-foreground/solid-text-active
        `,

        destructive: `
          ${FILLED_RING}
          bg-destructive text-destructive-foreground
          enabled:hover:bg-destructive/solid-hover
          enabled:active:bg-destructive/solid-active
          enabled:active:text-destructive-foreground/solid-text-active
        `,

        link: `
          text-primary underline-offset-4
          enabled:hover:underline
        `,

        // Amber: allowed, but think first. The text does not fade on press, or it would be
        // hard to read on the light theme.
        warning: `
          ${FILLED_RING}
          bg-warning-soft text-warning-soft-foreground
          enabled:hover:bg-warning-soft/solid-hover
          enabled:active:bg-warning-soft/solid-active
        `,

        ghostWarning: `
          text-warning-soft-foreground
          enabled:hover:bg-warning/control
          enabled:active:bg-warning/secondary
        `,
      },
      size: {
        default: 'h-9 gap-2 px-4 py-2 leading-4',
        sm: 'h-8 px-3 py-1.5 leading-4',
        lg: 'h-10 px-6 py-2 text-base/5',
        icon: 'size-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

type ButtonProps<T extends ValidComponent = 'button'> =
  ButtonPrimitive.ButtonRootProps<T> &
    VariantProps<typeof buttonVariants> & {
      /** Takes no presses but keeps the focus, unless it is `disabled` as well. */
      loading?: boolean;
      leadingIcon?: Component;
      trailingIcon?: Component;
      class?: string | undefined;
      children?: JSX.Element;
    };

const Button = <T extends ValidComponent = 'button'>(
  props: PolymorphicProps<T, ButtonProps<T>>,
) => {
  const others = omit(
    props as ComponentProps<'button'> & ButtonProps,
    'variant',
    'size',
    'loading',
    'leadingIcon',
    'trailingIcon',
    'class',
    'children',
    'aria-disabled',
    'onClick',
  );

  const handleClick = createLoadingClick(
    () => props.loading,
    () => (props as ComponentProps<'button'>).onClick,
  );

  return (
    <ButtonPrimitive.Root
      class={cn(
        'relative',
        buttonVariants({ variant: props.variant, size: props.size }),
        {
          'animate-pulse-border delay-200': props.loading,
        },
        props.class,
      )}
      style={{
        '--pulse-color': 'var(--foreground)',
      }}
      aria-busy={props.loading ? 'true' : undefined}
      aria-disabled={props.loading ? 'true' : props['aria-disabled']}
      onClick={handleClick}
      {...others}
    >
      <Dynamic component={props.leadingIcon} />

      {props.children}

      <Dynamic component={props.trailingIcon} />
    </ButtonPrimitive.Root>
  );
};

export type { ButtonProps };
export { Button, buttonVariants, FILLED_RING };
