import { createMemo } from 'solid-js';

import { hasProgressPercent } from '../model/progressCard';
import { useProgressIndex } from '../model/progressStore';
import { getInstanceBars, getShownFraction } from '../model/progressTask';

/**
 * How far the install of an instance is, 0 to 1; `null` when nothing counts it. Reading it
 * follows the bar, so read it only for an instance that is being installed.
 */
export const useInstallFraction = () => {
  const index = useProgressIndex();
  const bars = createMemo(() => getInstanceBars(index()));

  return (instanceId: string): number | null => {
    const bar = bars().get(instanceId);

    return bar && hasProgressPercent(bar)
      ? getShownFraction(index(), bar)
      : null;
  };
};
