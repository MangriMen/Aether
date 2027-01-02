import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { WorldIsland } from '@/features/world';
import { cn } from '@/shared/utils';

import { useWorldLook, type WorldLookSource } from '../lib/useWorldLook';

export type InstanceIslandProps = Omit<ComponentProps<'div'>, 'id'> &
  WorldLookSource & {
    /** Its game runs. */
    isPlaying?: boolean | undefined;
  };

/**
 * The island of an instance, in the state the instance is in. The slot takes the height it is
 * given and the width that goes with it.
 */
export const InstanceIsland: Component<InstanceIslandProps> = (props) => {
  const others = omit(
    props,
    'id',
    'cubeSeed',
    'installStage',
    'timePlayed',
    'isBroken',
    'isPlaying',
    'class',
  );

  const look = useWorldLook(props);

  return (
    <WorldIsland
      seed={look.seed()}
      state={look.state()}
      secondsPlayed={look.secondsPlayed()}
      progress={look.progress()}
      isPlaying={props.isPlaying}
      // The island and the shadow beside and under it.
      class={cn('aspect-[1.6] min-w-0 shrink-0', props.class)}
      {...others}
    />
  );
};
