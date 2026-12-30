import { createMemo } from 'solid-js';

import { useBuiltFraction } from '@/features/progress';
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
    state() === 'installing' ? useBuiltFraction() : undefined,
  );

  // Between two bars, and between the end of the last one and the new stage, what was last
  // said still holds.
  const progress = createMemo<number | null>((previous) => {
    const fraction = getFraction();

    return fraction ? (fraction(source.id) ?? previous ?? null) : null;
  });

  return {
    seed: () => getSeedFromId(source.id),
    state,
    secondsPlayed: () => source.timePlayed ?? 0,
    progress,
  };
};
