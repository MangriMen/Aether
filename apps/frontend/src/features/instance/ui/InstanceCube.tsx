import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createMemo, omit } from 'solid-js';

import { useInstallFraction } from '@/features/progress';
import { getSeedFromId, WorldCube } from '@/features/world';

import type { InstanceInstallStage } from '../model/installStage';

import { getCubeState } from '../model/cubeState';

export type InstanceCubeProps = Omit<ComponentProps<'div'>, 'id'> & {
  id: string;
  installStage?: InstanceInstallStage | undefined;
  timePlayed?: number | undefined;
  isBroken?: boolean | undefined;
};

/** The cube of an instance, in the state the instance is in. */
export const InstanceCube: Component<InstanceCubeProps> = (props) => {
  const others = omit(props, 'id', 'installStage', 'timePlayed', 'isBroken');

  const state = () => getCubeState(props.installStage, props.isBroken ?? false);

  const isInstalling = createMemo(() => state() === 'installing');

  // Reading the bars follows them: only the cube of an install does.
  const getFraction = createMemo(() =>
    isInstalling() ? useInstallFraction() : undefined,
  );

  return (
    <WorldCube
      seed={getSeedFromId(props.id)}
      state={state()}
      secondsPlayed={props.timePlayed ?? 0}
      progress={getFraction()?.(props.id) ?? 0}
      {...others}
    />
  );
};
