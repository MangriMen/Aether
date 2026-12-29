import {
  isInstalled,
  isInstallRunning,
  type Instance,
  type InstanceInstallStage,
} from '@/features/instance';

export const MAX_RECENT_INSTANCES = 7;

type Dated = Pick<Instance, 'id' | 'created' | 'lastPlayed'>;

export type RecentSelection = {
  /** How many fit. */
  limit: number;
  /** The ids shown before: these keep their order. */
  previousIds: readonly Dated['id'][];
  /** The instances that must be among them, the less dispensable first. */
  requiredIds: readonly (Dated['id'] | null | undefined)[];
};

/** A new instance is as recent as a played one, so that it is at hand right away. */
const recency = (instance: Dated) =>
  Date.parse(instance.lastPlayed ?? instance.created);

/**
 * The most recently played instances that fit. Playing one does not move it: those already shown
 * stay where they are, and only the ones that come in take their place by recency.
 */
export const selectRecentInstances = <T extends Dated>(
  instances: readonly T[],
  { limit, previousIds, requiredIds }: RecentSelection,
): T[] => {
  const byId = new Map(instances.map((instance) => [instance.id, instance]));
  const byRecency = [...instances].sort((a, b) => recency(b) - recency(a));

  const required = new Set(
    requiredIds.filter(
      (id): id is Dated['id'] => typeof id === 'string' && byId.has(id),
    ),
  );
  // The required ones first, then as many of the others as there is room for.
  const chosen = new Set([...required].slice(0, limit));

  for (const { id } of byRecency) {
    if (chosen.size >= limit) {
      break;
    }

    chosen.add(id);
  }

  const ids = previousIds.filter((id) => chosen.has(id));

  byRecency
    .filter(({ id }) => chosen.has(id))
    .forEach(({ id }, index) => {
      if (!ids.includes(id)) {
        ids.splice(index, 0, id);
      }
    });

  return ids.map((id) => byId.get(id)!);
};

export type RecentInstanceState =
  | 'installing'
  | 'launching'
  | 'running'
  | 'notInstalled';

/** What the sidebar marks an instance with; nothing for one that is ready and idle. */
export const getRecentInstanceState = (
  installStage: InstanceInstallStage,
  running: { isRunning: boolean; isLaunching?: boolean } | undefined,
): RecentInstanceState | undefined => {
  // A launch may start an install: that is what goes on then.
  if (isInstallRunning(installStage)) {
    return 'installing';
  }

  if (running?.isRunning) {
    return 'running';
  }

  if (running?.isLaunching) {
    return 'launching';
  }

  return isInstalled(installStage) ? undefined : 'notInstalled';
};
