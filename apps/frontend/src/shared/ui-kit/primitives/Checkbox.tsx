import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { JSX, ValidComponent } from '@solidjs/web';

import * as CheckboxPrimitive from '@kobalte/core/checkbox';
import IconMdiCheck from '~icons/mdi/check';
import IconMdiMinus from '~icons/mdi/minus';
import { Show, omit } from 'solid-js';

import { cn } from '@/shared/utils';

type CheckboxRootProps<T extends ValidComponent = 'div'> =
  CheckboxPrimitive.CheckboxRootProps<T> & {
    label?: JSX.Element;
    /** More about what the label names, under it. */
    description?: JSX.Element;
    class?: string;
  };

const Checkbox = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, CheckboxRootProps<T>>,
) => {
  const others = omit(
    props as CheckboxRootProps,
    'label',
    'description',
    'class',
  );

  return (
    <CheckboxPrimitive.Root
      class={cn(
        `
          group gap-2 inline-flex items-center
          data-disabled:cursor-not-allowed data-disabled:opacity-50
        `,
        // The box stands by the first line.
        { 'items-start *:data-[slot=box]:mt-0.5': props.description },
        props.class,
      )}
      {...others}
    >
      <CheckboxPrimitive.Input class='peer' />
      <CheckboxPrimitive.Control
        data-slot='box'
        class='
          size-4 rounded-sm border-border-dynamic/15 bg-secondary/control
          peer-focus-visible:ring-ring
          not-data-disabled:hover:border-border-dynamic/25
          not-data-disabled:hover:bg-secondary/hover
          data-checked:bg-primary data-checked:text-primary-foreground
          not-data-disabled:data-checked:hover:bg-primary/solid-hover
          shrink-0 border transition-colors
          peer-focus-visible:ring-2 peer-focus-visible:ring-inset
          peer-focus-visible:outline-none
          not-data-disabled:active:scale-95
          data-checked:border-none data-checked:brightness-110
        '
      >
        <CheckboxPrimitive.Indicator class='data-checked:hidden'>
          <IconMdiMinus class='size-4' />
        </CheckboxPrimitive.Indicator>
        <CheckboxPrimitive.Indicator class='data-indeterminate:hidden'>
          <IconMdiCheck class='size-4' />
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Control>
      <Show
        when={props.description}
        fallback={
          <Show when={props.label}>
            <CheckboxPrimitive.Label>{props.label}</CheckboxPrimitive.Label>
          </Show>
        }
      >
        <div class='min-w-0 flex flex-col'>
          <CheckboxPrimitive.Label>{props.label}</CheckboxPrimitive.Label>
          <CheckboxPrimitive.Description class='text-muted-foreground wrap-anywhere'>
            {props.description}
          </CheckboxPrimitive.Description>
        </div>
      </Show>
    </CheckboxPrimitive.Root>
  );
};

export { Checkbox };
export type { CheckboxRootProps };
