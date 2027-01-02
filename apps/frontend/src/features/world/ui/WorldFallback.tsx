import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { Image } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { WorldState } from '../model/world';

import { getWorldColor } from '../model/color';

export type WorldFallbackProps = ComponentProps<'div'> & {
  seed: number;
  state: WorldState;
};

/** The plain icon of a cube on the color of the world: it stands in where nothing is drawn. */
export const WorldFallback: Component<WorldFallbackProps> = (props) => {
  const others = omit(props, 'seed', 'state', 'class');

  // Nothing but the color and the paleness tells an instance apart here.
  const isPale = () => props.state === 'absent' || props.state === 'broken';

  return (
    <Image
      aria-hidden='true'
      class={cn(props.class, { 'opacity-50': isPale() })}
      style={{ 'background-color': getWorldColor(props.seed) }}
      data-world-fallback=''
      {...others}
    />
  );
};
