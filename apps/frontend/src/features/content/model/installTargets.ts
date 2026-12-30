import { getInstanceRecency, type Instance } from '@/features/instance';

/** The instances whose name holds what was typed, the recent ones first. */
export const findInstances = (
  instances: readonly Instance[],
  query: string,
): Instance[] => {
  const wanted = query.toLowerCase();

  return instances
    .filter((instance) => instance.name.toLowerCase().includes(wanted))
    .sort((a, b) => getInstanceRecency(b) - getInstanceRecency(a));
};
