import type { Instance } from './instance';

/** A new instance is as recent as a played one, so that it is at hand right away. */
export const getInstanceRecency = (
  instance: Pick<Instance, 'created' | 'lastPlayed'>,
) => Date.parse(instance.lastPlayed ?? instance.created);
