import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';

import * as SeparatorPrimitive from '@kobalte/core/separator';
import { omit } from 'solid-js';

import { cn } from '@/shared/utils';

type SeparatorRootProps<T extends ValidComponent = 'hr'> =
  SeparatorPrimitive.SeparatorRootProps<T> & { class?: string | undefined };

const Separator = <T extends ValidComponent = 'hr'>(
  props: PolymorphicProps<T, SeparatorRootProps<T>>,
) => {
  const others = omit(props as SeparatorRootProps, 'class', 'orientation');
  return (
    <SeparatorPrimitive.Root
      orientation={props.orientation ?? 'horizontal'}
      class={cn(
        'bg-border shrink-0',
        props.orientation === 'vertical' ? 'h-full w-px' : 'h-px w-full',
        props.class,
      )}
      {...others}
    />
  );
};

export { Separator };
