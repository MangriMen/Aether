import type { ComponentProps } from '@solidjs/web';

import {
  createSignal,
  onCleanup,
  onSettled,
  type Component,
  omit,
} from 'solid-js';

import { cn } from '@/shared/utils';

export type InheritanceLabelProps = ComponentProps<'span'> & {
  label?: string;
  inheritanceLabel?: string;
  isInheritance?: boolean;
};

export const InheritanceLabel: Component<InheritanceLabelProps> = (props) => {
  const others = omit(
    props,
    'label',
    'inheritanceLabel',
    'isInheritance',
    'class',
  );

  // The settings values arrive right after mount; without waiting a frame the label
  // would fade in every time the form opens.
  const [isReady, setIsReady] = createSignal(false);

  let timerId: number | undefined;

  onSettled(() => {
    timerId = requestAnimationFrame(() => {
      setIsReady(true);
    });
  });

  onCleanup(() => {
    if (timerId !== undefined) {
      cancelAnimationFrame(timerId);
    }
  });

  return (
    <span
      class={cn(
        'gap-2 text-lg font-medium inline-flex items-baseline',
        props.class,
      )}
      {...others}
    >
      {props.label}
      <span
        class={cn(
          'text-sm font-normal text-muted-foreground invisible italic opacity-0',
          {
            'transition-opacity': isReady(),
            'visible opacity-100': props.isInheritance,
          },
        )}
      >
        {props.inheritanceLabel}
      </span>
    </span>
  );
};
