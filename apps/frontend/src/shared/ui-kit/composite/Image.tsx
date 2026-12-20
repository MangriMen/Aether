import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import IconMdiCubeOutline from '~icons/mdi/cube-outline';
import { createSignal, Show, omit } from 'solid-js';

import { cn } from '@/shared/utils';

import { ResponsiveIcon } from './ResponsiveIcon';

export type ImageProps = ComponentProps<'div'> &
  Pick<ComponentProps<'img'>, 'src' | 'alt'> & {
    imgClass?: string;
  };

export const Image: Component<ImageProps> = (props) => {
  const others = omit(props, 'src', 'alt', 'class', 'imgClass');

  // Track the src that failed rather than a boolean, so a new src is retried
  // without an effect.
  const [failedSrc, setFailedSrc] = createSignal<string>();

  const handleError = () => {
    setFailedSrc(props.src || undefined);
  };

  return (
    <div
      class={cn(
        `
          size-16 rounded-md bg-secondary/secondary flex items-center
          justify-center border
        `,
        props.class,
      )}
      {...others}
    >
      <Show
        when={props.src && failedSrc() !== props.src}
        fallback={
          <ResponsiveIcon
            class='text-foreground/85'
            icon={IconMdiCubeOutline}
          />
        }
      >
        <img
          class={cn('size-full', props.imgClass)}
          src={props.src}
          alt={props.alt ?? ''}
          onError={handleError}
        />
      </Show>
    </div>
  );
};
