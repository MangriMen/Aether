import { createMemo } from 'solid-js';

import { useInstallFraction } from '@/features/progress';
import { getSeedFromId } from '@/features/world';

import type { InstanceInstallStage } from '../model/installStage';

import { getWorldState } from '../model/worldState';

export type WorldLookSource = {
  id: string;
  installStage?: InstanceInstallStage | undefined;
  timePlayed?: number | undefined;
  isBroken?: boolean | undefined;
};

/** What the cube or the island of an instance is drawn from. */
export const useWorldLook = (source: WorldLookSource) => {
  const state = createMemo(() =>
    getWorldState(source.installStage, source.isBroken ?? false),
  );

  // Reading the bars follows them: only the picture of an install does.
  const getFraction = createMemo(() =>
    state() === 'installing' ? useInstallFraction() : undefined,
  );

  return {
    seed: () => getSeedFromId(source.id),
    state,
    secondsPlayed: () => source.timePlayed ?? 0,
    progress: () => getFraction()?.(source.id) ?? 0,
  };
};
