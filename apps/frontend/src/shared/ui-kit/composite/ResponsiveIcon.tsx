import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createElementSize } from '@solid-primitives/resize-observer';
import { createMemo, createSignal, omit } from 'solid-js';

import { cn } from '@/shared/utils';

export type ResponsiveIconProps = {
  icon: Component<ComponentProps<'svg'>>;
  class?: string;
};

export const ResponsiveIcon: Component<ResponsiveIconProps> = (props) => {
  const others = omit(props, 'icon', 'class');
  const [target, setTarget] = createSignal<HTMLElement>();

  const size = createElementSize(target);

  const iconSize = createMemo(() =>
    size.height ? `${size.height}px` : undefined,
  );

  const style = createMemo(() => ({
    'font-size': iconSize(),
  }));

  return (
    <props.icon
      ref={setTarget}
      class={cn(
        'inline-flex size-full items-center justify-center',
        props.class,
      )}
      style={style()}
      {...others}
    />
  );
};
