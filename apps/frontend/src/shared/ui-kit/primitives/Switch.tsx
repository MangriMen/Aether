import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { JSX, ValidComponent } from '@solidjs/web';

import * as SwitchPrimitive from '@kobalte/core/switch';
import { omit } from 'solid-js';

import { cn } from '@/shared/utils';

const Switch = SwitchPrimitive.Root;
const SwitchDescription = SwitchPrimitive.Description;
const SwitchErrorMessage = SwitchPrimitive.ErrorMessage;

type SwitchControlProps = SwitchPrimitive.SwitchControlProps & {
  class?: string | undefined;
  children?: JSX.Element;
  /** Names the focusable input, not the wrapping control. */
  'aria-labelledby'?: string | undefined;
};

const SwitchControl = <T extends ValidComponent = 'input'>(
  props: PolymorphicProps<T, SwitchControlProps>,
) => {
  const others = omit(
    props as SwitchControlProps,
    'class',
    'children',
    'aria-labelledby',
  );
  return (
    <>
      {/* An outline, not a ring: the thumb fills the height and would hide an inset shadow. */}
      <SwitchPrimitive.Input
        aria-labelledby={props['aria-labelledby']}
        class={cn(
          `
            [&:focus-visible+div]:outline-2
            [&:focus-visible+div]:-outline-offset-2
            [&:focus-visible+div]:outline-ring
            [&:focus-visible+div]:outline-solid
          `,
          props.class,
        )}
      />
      <SwitchPrimitive.Control
        class={cn(
          `
            h-6 w-11 bg-secondary/card
            data-checked:bg-primary
            inline-flex shrink-0 cursor-pointer items-center rounded-full
            border-muted-foreground border-2
            data-checked:border-transparent
            dark:border-transparent
            transition-[color,background-color,border-color,box-shadow]
            data-disabled:cursor-not-allowed data-disabled:opacity-50
          `,
          props.class,
        )}
        {...others}
      >
        {props.children}
      </SwitchPrimitive.Control>
    </>
  );
};

type SwitchThumbProps = SwitchPrimitive.SwitchThumbProps & {
  class?: string | undefined;
};

const SwitchThumb = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, SwitchThumbProps>,
) => {
  const others = omit(props as SwitchThumbProps, 'class');
  return (
    // By day the track of a switch that is off is as pale as the card under it: its edge and a
    // smaller dark thumb show it.
    <SwitchPrimitive.Thumb
      class={cn(
        `
          size-5 translate-x-0 bg-muted-foreground shadow-lg scale-75
          data-checked:translate-x-5 data-checked:bg-background
          data-checked:scale-100
          dark:bg-background dark:scale-100
          pointer-events-none block rounded-full ring-0
          transition-[translate,scale,background-color]
        `,
        props.class,
      )}
      {...others}
    />
  );
};

type SwitchLabelProps = SwitchPrimitive.SwitchLabelProps & {
  class?: string | undefined;
};

const SwitchLabel = <T extends ValidComponent = 'label'>(
  props: PolymorphicProps<T, SwitchLabelProps>,
) => {
  const others = omit(props as SwitchLabelProps, 'class');
  return (
    <SwitchPrimitive.Label
      class={cn(
        `
          text-sm font-medium
          data-disabled:text-muted-foreground
          leading-none
          data-disabled:cursor-not-allowed
        `,
        props.class,
      )}
      {...others}
    />
  );
};

export {
  Switch,
  SwitchControl,
  SwitchThumb,
  SwitchLabel,
  SwitchDescription,
  SwitchErrorMessage,
};
