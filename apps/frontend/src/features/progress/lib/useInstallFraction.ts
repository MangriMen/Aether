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
      ? {
          id: bar.progressBarId,
          fraction: getShownFraction(index(), bar),
          // A running bar that says no share is shown as full elsewhere.
          isUnknown:
            bar.status.type === 'running' &&
            (bar.fraction === null || bar.fraction === undefined),
        }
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
 * The same for what is built by it: never less than the bar has already said, so that it does
 * not come apart when a count jumps back, and `null` while the bar says no share. A new bar
 * starts over.
 */
export const useBuiltFraction = () => {
  const getBar = useInstallBars();

  return (instanceId: string): number | null => {
    const bar = getBar(instanceId);

    if (!bar || bar.isUnknown) {
      return null;
    }

    const fraction = Math.max(bar.fraction, furthest.get(bar.id) ?? 0);
    furthest.set(bar.id, fraction);

    return fraction;
  };
};
