import { createMemo } from 'solid-js';

import { useBuiltFraction } from '@/features/progress';
import { getSeedFromId } from '@/features/world';

import type { InstanceInstallStage } from '../model/installStage';

import { getWorldState } from '../model/worldState';

export type WorldLookSource = {
  id: string;
  /** The stored number of its cube; without one the number comes from the id. */
  cubeSeed: number | null | undefined;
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
  // said still holds. Held for its instance: the place may be taken by another one.
  const held = createMemo<{ id: string; fraction: number } | null>(
    (previous) => {
      const getShare = getFraction();

      if (!getShare) {
        return null;
      }

      const { id } = source;
      const fraction = getShare(id);

      if (fraction === null) {
        return previous?.id === id ? previous : null;
      }

      return { id, fraction };
    },
  );

  return {
    // `??`: zero is a number of its own.
    seed: () => source.cubeSeed ?? getSeedFromId(source.id),
    state,
    secondsPlayed: () => source.timePlayed ?? 0,
    progress: () => held()?.fraction ?? null,
  };
};
