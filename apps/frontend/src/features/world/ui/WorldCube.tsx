import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createSignal, omit, Show } from 'solid-js';

import type { WorldState } from '../model/world';

import { useCubeRenderer } from '../lib/useCubeRenderer';
import { CubeCanvas } from './CubeCanvas';
import { WorldFallback } from './WorldFallback';

export type WorldCubeProps = ComponentProps<'div'> & {
  seed: number;
  state: WorldState;
  secondsPlayed: number;
  /** From 0 to 1, while installing. */
  progress: number;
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

  return (
    <Show
      when={renderer.isAvailable() && !hasFailed()}
      fallback={
        <WorldFallback
          seed={props.seed}
          state={props.state}
          class={props.class}
          {...others}
        />
      }
    >
      <CubeCanvas
        class={props.class}
        look={{
          seed: props.seed,
          state: props.state,
          secondsPlayed: props.secondsPlayed,
          progress: props.progress,
        }}
        onDrawError={() => setHasFailed(true)}
        {...others}
      />
    </Show>
  );
};
