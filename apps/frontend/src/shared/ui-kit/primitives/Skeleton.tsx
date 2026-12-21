import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';

import * as SkeletonPrimitive from '@kobalte/core/skeleton';
import { omit } from 'solid-js';

import { cn } from '@/shared/utils';

type SkeletonRootProps<T extends ValidComponent = 'div'> =
  SkeletonPrimitive.SkeletonRootProps<T> & { class?: string | undefined };

const Skeleton = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, SkeletonRootProps<T>>,
) => {
  const others = omit(props as SkeletonRootProps, 'class');
  return (
    <SkeletonPrimitive.Root
      class={cn(
        `
          bg-secondary/10
          data-[animate='true']:animate-pulse
        `,
        props.class,
      )}
      {...others}
    />
  );
};

export type { SkeletonRootProps };
export { Skeleton };
