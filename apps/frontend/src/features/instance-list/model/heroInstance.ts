import type { Instance } from '@/features/instance';

import type { PlayStamp } from './instanceOrder';

/**
 * The instance at the top of the page: the last one played, or made if it never was. One that is
 * not installed comes after all the others: there is nothing to play in it.
 */
export const pickHeroInstance = (
  instances: readonly Instance[],
  stampOf: (instance: Instance) => PlayStamp,
): Instance | undefined => {
  const missing = (instance: Instance) =>
    Number(instance.installStage === 'not_installed');

  return [...instances].sort(
    (a, b) =>
      missing(a) - missing(b) ||
      stampOf(b).recency - stampOf(a).recency ||
      a.id.localeCompare(b.id),
  )[0];
};
