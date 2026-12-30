import { createMemo } from 'solid-js';

import type { ProgressEvent } from '../model/progressEvent';

import { hasProgressPercent } from '../model/progressCard';
import { useProgressIndex } from '../model/progressStore';
import { getInstanceBars, getShownFraction } from '../model/progressTask';

/** The bar of the install of an instance, when it counts progress. */
const useInstallBars = () => {
  const index = useProgressIndex();
  const bars = createMemo(() => getInstanceBars(index()));

  return (instanceId: string) => {
    const bar: ProgressEvent | undefined = bars().get(instanceId);

    return bar && hasProgressPercent(bar)
      ? { id: bar.progressBarId, fraction: getShownFraction(index(), bar) }
      : null;
  };
};

/**
 * How far the install of an instance is, 0 to 1; `null` when nothing counts it. Reading it
 * follows the bar, so read it only for an instance that is being installed.
 */
export const useInstallFraction = () => {
  const getBar = useInstallBars();

  return (instanceId: string): number | null =>
    getBar(instanceId)?.fraction ?? null;
};

// The furthest every bar has been, by its id: one run never comes by the same id again.
const furthest = new Map<string, number>();

/**
 * The same, and never less than the bar has already said: for what is built by it, which is
 * not to come apart when a count jumps back. A new bar starts over.
 */
export const useBuiltFraction = () => {
  const getBar = useInstallBars();

  return (instanceId: string): number | null => {
    const bar = getBar(instanceId);

    if (!bar) {
      return null;
    }

    const fraction = Math.max(bar.fraction, furthest.get(bar.id) ?? 0);
    furthest.set(bar.id, fraction);

    return fraction;
  };
};
