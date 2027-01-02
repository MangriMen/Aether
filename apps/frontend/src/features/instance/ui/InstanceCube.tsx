import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { WorldCube } from '@/features/world';

import { useWorldLook, type WorldLookSource } from '../lib/useWorldLook';

export type InstanceCubeProps = Omit<ComponentProps<'div'>, 'id'> &
  WorldLookSource;

/** The cube of an instance, in the state the instance is in. */
export const InstanceCube: Component<InstanceCubeProps> = (props) => {
  const others = omit(
    props,
    'id',
    'cubeSeed',
    'installStage',
    'timePlayed',
    'isBroken',
  );

  const look = useWorldLook(props);

  return (
    <WorldCube
      seed={look.seed()}
      state={look.state()}
      secondsPlayed={look.secondsPlayed()}
      progress={look.progress()}
      {...others}
    />
  );
};
