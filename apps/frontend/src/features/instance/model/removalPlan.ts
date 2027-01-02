import type { Instance } from './instance';
import type { RemovalBlock } from './runningInstances';

import { isBrokenItem, type BrokenInstance } from './brokenInstance';
import { isInstallRunning } from './installStage';

/**
 * An instance a removal of several is asked about, as it was then. Copied, not held: the lists
 * put a new instance with the id of a removed one into the same object.
 */
export type RemovalTarget =
  | {
      isBroken: false;
      id: string;
      name: string;
      /** Tells the instance from a later one with its id. */
      created: string;
      isPinned: boolean;
      isInstalling: boolean;
    }
  | {
      isBroken: true;
      id: string;
      name: string;
      origin: BrokenInstance['origin'];
      reason: BrokenInstance['reason'];
      hasFolder: boolean;
    };

export type KeptInstance = { name: string; block: RemovalBlock };

export type RemovalPlan = {
  remove: RemovalTarget[];
  /** Selected and not to be removed now. */
  keep: KeptInstance[];
};

const toTarget = (
  instance: Instance | BrokenInstance,
  pinnedId: string | null | undefined,
): RemovalTarget =>
  isBrokenItem(instance)
    ? {
        isBroken: true,
        id: instance.id,
        name: instance.id,
        origin: instance.origin,
        // By value, through the store proxy it may be in.
        reason: JSON.parse(
          JSON.stringify(instance.reason),
        ) as BrokenInstance['reason'],
        hasFolder: instance.dir !== null,
      }
    : {
        isBroken: false,
        id: instance.id,
        name: instance.name,
        created: instance.created,
        isPinned: instance.id === pinnedId,
        isInstalling: isInstallRunning(instance.installStage),
      };

/** Whether the damaged one of the list is still the one that was asked about. */
export const isSameBroken = (
  target: Extract<RemovalTarget, { isBroken: true }>,
  other: BrokenInstance,
): boolean =>
  other.id === target.id &&
  other.origin === target.origin &&
  JSON.stringify(other.reason) === JSON.stringify(target.reason);

export const planRemoval = (
  selected: readonly (Instance | BrokenInstance)[],
  options: {
    getBlock: (id: string) => RemovalBlock | undefined;
    pinnedId: string | null | undefined;
    /** Goes last: the block at the top is not to be rebuilt at every step. */
    lastId: string | undefined;
  },
): RemovalPlan => {
  const plan: RemovalPlan = { remove: [], keep: [] };

  for (const instance of selected) {
    const block = options.getBlock(instance.id);
    const target = toTarget(instance, options.pinnedId);

    if (block) {
      plan.keep.push({ name: target.name, block });
    } else {
      plan.remove.push(target);
    }
  }

  // The sort is stable: the others stay in their order.
  plan.remove.sort(
    (a, b) => Number(a.id === options.lastId) - Number(b.id === options.lastId),
  );

  return plan;
};
