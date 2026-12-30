import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createSignal, omit, Show } from 'solid-js';

import { Image } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { WorldState } from '../model/world';

import { useCubeRenderer } from '../lib/useCubeRenderer';
import { getPalette } from '../model/color';
import { CubeCanvas } from './CubeCanvas';

export type WorldCubeProps = ComponentProps<'div'> & {
  seed: number;
  state?: WorldState;
  secondsPlayed?: number;
  /** From 0 to 1, while installing. */
  progress?: number;
};

/**
 * The cube of a world. Where it cannot be drawn, the plain icon of a cube on the color of the
 * world stands in.
 */
export const WorldCube: Component<WorldCubeProps> = (props) => {
  const others = omit(
    props,
    'seed',
    'state',
    'secondsPlayed',
    'progress',
    'class',
  );

  const renderer = useCubeRenderer();
  const [hasFailed, setHasFailed] = createSignal(false);

  const color = () => `rgb(${getPalette(props.seed)[0].join(' ')})`;

  // Nothing but the color and the paleness tells an instance apart here.
  const isPale = () => props.state === 'absent' || props.state === 'broken';

  return (
    <Show
      when={renderer.isAvailable() && !hasFailed()}
      fallback={
        <Image
          aria-hidden='true'
          class={cn(props.class, { 'opacity-50': isPale() })}
          style={{ 'background-color': color() }}
          data-world-fallback=''
          {...others}
        />
      }
    >
      <CubeCanvas
        class={props.class}
        look={{
          seed: props.seed,
          state: props.state ?? 'ready',
          secondsPlayed: props.secondsPlayed ?? 0,
          progress: props.progress ?? 0,
        }}
        onDrawError={() => setHasFailed(true)}
        {...others}
      />
    </Show>
  );
};
