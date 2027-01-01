import type { Instance } from '@/features/instance';

import type { StampOf } from './instanceOrder';

/**
 * The instance at the top of the page: the pinned one, installed or not. Without one, the last
 * one played, or made if it never was; one that is not installed comes after all the others then,
 * as there is nothing to play in it.
 */
export const pickHeroInstance = (
  instances: readonly Instance[],
  stampOf: StampOf,
  pinnedId?: string | null,
): Instance | undefined => {
  const missing = (instance: Instance) =>
    Number(instance.installStage === 'not_installed');

  return (
    instances.find(({ id }) => id === pinnedId) ??
    [...instances].sort(
      (a, b) =>
        missing(a) - missing(b) ||
        stampOf(b).recency - stampOf(a).recency ||
        a.id.localeCompare(b.id),
    )[0]
  );
};
