import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createSignal, omit, Show } from 'solid-js';

import { cn } from '@/shared/utils';

import type { WorldLook } from '../model/world';

import { useIslandRenderer } from '../lib/useIslandRenderer';
import { IslandCanvas } from './IslandCanvas';
import { WorldFallback } from './WorldFallback';

export type WorldIslandProps = ComponentProps<'div'> & WorldLook;

/**
 * The island of a world, in a slot of the size the caller gives it. Where it cannot be drawn,
 * the plain icon stands in the same slot, so nothing around moves.
 */
export const WorldIsland: Component<WorldIslandProps> = (props) => {
  const others = omit(
    props,
    'seed',
    'state',
    'secondsPlayed',
    'progress',
    'isPlaying',
    'class',
  );

  const renderer = useIslandRenderer();
  // The place stays when another instance takes it: one failure is not held against the next.
  const [failedSeed, setFailedSeed] = createSignal<number>();

  return (
    <div
      // Decoration: the name of the instance is beside it. Presses go past it, save where
      // the mouse may turn the island.
      aria-hidden='true'
      class={cn('relative pointer-events-none', props.class)}
      {...others}
    >
      <Show
        when={renderer.isAvailable() && failedSeed() !== props.seed}
        fallback={
          <WorldFallback
            seed={props.seed}
            state={props.state}
            class='top-0 right-0 absolute aspect-square h-full w-auto'
          />
        }
      >
        <IslandCanvas
          look={{
            seed: props.seed,
            state: props.state,
            secondsPlayed: props.secondsPlayed,
            progress: props.progress,
            isPlaying: props.isPlaying,
          }}
          onDrawError={() => setFailedSeed(props.seed)}
        />
      </Show>
    </div>
  );
};
