import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ComponentProps, JSX, ValidComponent } from '@solidjs/web';
import type { VariantProps } from 'class-variance-authority';
import type { Component } from 'solid-js';

import * as ButtonPrimitive from '@kobalte/core/button';
import { Dynamic } from '@solidjs/web';
import IconMdiLoading from '~icons/mdi/loading';
import { cva } from 'class-variance-authority';
import { Match, Switch, omit } from 'solid-js';

import { cn } from '@/shared/utils';

import { createLoadingClick } from '../lib/createLoadingClick';
import { buttonVariants } from './Button';

const SVG_CHILD_FILL_VARIANTS = {
  background: '[&_svg]:fill-background',
  foreground: '[&_svg]:fill-foreground',
  destructive: '[&_svg]:fill-destructive-foreground',
  success: '[&_svg]:fill-success-foreground',
};

const iconButtonVariants = cva('aspect-square', {
  variants: {
    variant: {
      default: SVG_CHILD_FILL_VARIANTS.background,
      destructive: SVG_CHILD_FILL_VARIANTS.destructive,
      success: SVG_CHILD_FILL_VARIANTS.success,
      outline: SVG_CHILD_FILL_VARIANTS.foreground,
      secondary: SVG_CHILD_FILL_VARIANTS.background,
      ghost: SVG_CHILD_FILL_VARIANTS.foreground,
      link: SVG_CHILD_FILL_VARIANTS.foreground,
    },
    size: {
      default: 'size-9 rounded-md p-2 text-base',
      sm: 'size-6 rounded-md p-1 text-sm',
      lg: 'size-10 rounded-md p-2 text-xl',
    },
  },
  defaultVariants: {
    variant: 'default',
    size: 'default',
  },
});

type IconButtonProps<T extends ValidComponent = 'button'> =
  ButtonPrimitive.ButtonRootProps<T> &
    VariantProps<typeof iconButtonVariants> & {
      icon?: Component;
      /** Takes no presses but keeps the focus, unless it is `disabled` as well. */
      loading?: boolean;
      class?: string | undefined;
      children?: JSX.Element;
    };

const IconButton = <T extends ValidComponent = 'button'>(
  props: PolymorphicProps<T, IconButtonProps<T>>,
) => {
  const others = omit(
    props as ComponentProps<'button'> & IconButtonProps,
    'class',
    'variant',
    'size',
    'icon',
    'loading',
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
        buttonVariants({ variant: props.variant, size: props.size }),
        iconButtonVariants({ variant: props.variant, size: props.size }),
        props.class,
      )}
      aria-busy={props.loading ? 'true' : undefined}
      aria-disabled={props.loading ? 'true' : props['aria-disabled']}
      onClick={handleClick}
      {...others}
    >
      <Switch fallback={props.children}>
        <Match when={props.loading}>
          <IconMdiLoading class='animate-spin text-xl' />
        </Match>
        <Match when={props.icon}>
          {(icon) => <Dynamic component={icon()} />}
        </Match>
      </Switch>
    </ButtonPrimitive.Root>
  );
};

export type { IconButtonProps };
export { IconButton, iconButtonVariants };
