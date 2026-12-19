import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { JSX, ValidComponent } from '@solidjs/web';
import type { VariantProps } from 'class-variance-authority';
import type { Component } from 'solid-js';

import * as ButtonPrimitive from '@kobalte/core/button';
import { Dynamic } from '@solidjs/web';
import IconMdiLoading from '~icons/mdi/loading';
import { cva } from 'class-variance-authority';
import { Match, splitProps, Switch } from 'solid-js';

import { cn } from '@/shared/utils';

import { buttonVariants } from '../primitives/Button';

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
      loading?: boolean;
      class?: string | undefined;
      children?: JSX.Element;
    };

const IconButton = <T extends ValidComponent = 'button'>(
  props: PolymorphicProps<T, IconButtonProps<T>>,
) => {
  const [local, others] = splitProps(props as IconButtonProps, [
    'class',
    'variant',
    'size',
    'icon',
    'loading',
    'disabled',
    'children',
  ]);

  return (
    <ButtonPrimitive.Root
      class={cn(
        buttonVariants({ variant: local.variant, size: local.size }),
        iconButtonVariants({ variant: local.variant, size: local.size }),
        local.class,
      )}
      disabled={local.disabled || local.loading}
      {...others}
    >
      <Switch fallback={local.children}>
        <Match when={local.loading}>
          <IconMdiLoading class='animate-spin text-xl' />
        </Match>
        <Match when={local.icon}>
          {(icon) => <Dynamic component={icon()} />}
        </Match>
      </Switch>
    </ButtonPrimitive.Root>
  );
};

export type { IconButtonProps };
export { IconButton, iconButtonVariants };
