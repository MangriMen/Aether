import type { ComponentProps } from '@solidjs/web';

import {
  createSignal,
  onCleanup,
  onMount,
  splitProps,
  type Component,
} from 'solid-js';

import { cn } from '@/shared/utils';

export type InheritanceLabelProps = ComponentProps<'span'> & {
  label?: string;
  inheritanceLabel?: string;
  isInheritance?: boolean;
};

export const InheritanceLabel: Component<InheritanceLabelProps> = (props) => {
  const [local, others] = splitProps(props, [
    'label',
    'inheritanceLabel',
    'isInheritance',
    'class',
  ]);

  const [isReady, setIsReady] = createSignal(false);

  let timerId: number | undefined;

  onMount(() => {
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
        local.class,
      )}
      {...others}
    >
      {local.label}
      <span
        class={cn(
          'text-sm font-normal text-muted-foreground invisible italic opacity-0',
          {
            'transition-opacity': isReady(),
            'visible opacity-100': local.isInheritance,
          },
        )}
      >
        {local.inheritanceLabel}
      </span>
    </span>
  );
};
