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
  const rootProps = props as SkeletonRootProps;
  const others = omit(rootProps, 'class', 'style');

  // Kobalte always writes an inline size (`100%` by `auto`), which beats the
  // caller's classes and leaves an empty block with no height. Drop the
  // dimensions that no prop asked for and keep the full width as a class.
  const style = () => {
    if (typeof rootProps.style === 'string') {
      return rootProps.style;
    }

    return {
      ...(!rootProps.width && !rootProps.circle && { width: undefined }),
      ...(!rootProps.height && { height: undefined }),
      ...rootProps.style,
    };
  };

  return (
    <SkeletonPrimitive.Root
      class={cn(
        `
          w-full bg-secondary/10
          data-[animate='true']:animate-pulse
        `,
        props.class,
      )}
      style={style()}
      {...others}
    />
  );
};

export type { SkeletonRootProps };
export { Skeleton };
