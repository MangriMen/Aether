import { createStore, reconcile, snapshot } from 'solid-js';

import type { RunningProcessUpdate } from '@/features/process';

import type { RunningInstancesContextValue } from './runningInstancesContext';

import {
  isInstalled,
  isInstallRunning,
  type InstanceInstallStage,
} from './installStage';

export type RunningInstancesState =
  RunningInstancesContextValue[0]['instances'];

/**
 * Applies a process update to the running instances. A finished process leaves no entry
 * behind: the instance is not running and nothing is known about it any more.
 */
export const applyRunningProcessUpdate = (
  instances: RunningInstancesState,
  update: RunningProcessUpdate,
): RunningInstancesState => {
  const current = instances[update.instanceId];

  if (!update.isRunning) {
    // A late event of a process that was replaced by a newer one must not drop the newer one,
    // nor a launch that has no process yet.
    if (current === undefined || current.processId !== update.processId) {
      return instances;
    }

    const rest = { ...instances };

    delete rest[update.instanceId];

    return rest;
  }

  return {
    ...instances,
    [update.instanceId]: {
      processId: update.processId,
      isRunning: true,
      isLoading: false,
      ...(update.adopted ? { adopted: true } : {}),
    },
  };
};

/**
 * Replaces what is known of running processes with a fresh list: a game the list does not have
 * is not running, whatever the events said. A launch that has no process yet is kept.
 */
export const applyProcessSnapshot = (
  instances: RunningInstancesState,
  processes: { instanceId: string; processId: string; adopted?: boolean }[],
): RunningInstancesState => {
  const next: RunningInstancesState = {};

  for (const [id, current] of Object.entries(instances)) {
    if (current !== undefined && !current.isRunning) {
      next[id] = current;
    }
  }

  for (const { instanceId, processId, adopted } of processes) {
    next[instanceId] = {
      processId,
      isLoading: instances[instanceId]?.isLoading ?? false,
      isRunning: true,
      ...(adopted ? { adopted: true } : {}),
    };
  }

  return next;
};

/**
 * Whether the instance has something to stop: a game that runs, or a launch that has no game
 * yet. Which of the two is for the backend to tell.
 */
export const isStoppable = (
  running: { isRunning: boolean; isLaunching?: boolean } | undefined,
): boolean => running?.isRunning === true || running?.isLaunching === true;

export type LaunchControl = 'play' | 'stop' | 'blocked';

/**
 * What the launch button and the menu of an instance offer. A launch is called off while it
 * waits for the game; an install it started has its own progress, and is not called off there.
 */
export const getLaunchControl = (
  installStage: InstanceInstallStage,
  running:
    | { isLoading: boolean; isRunning: boolean; isLaunching?: boolean }
    | undefined,
): LaunchControl => {
  if (
    running?.isRunning ||
    (running?.isLaunching && !isInstallRunning(installStage))
  ) {
    return 'stop';
  }

  return running?.isLoading || !isInstalled(installStage) ? 'blocked' : 'play';
};

export type RemovalBlock = 'running' | 'launching' | 'removing';

/**
 * Why an instance cannot be removed right now: removing a game that runs or launches would
 * pull its files from under it, and one removal is enough. An install is no such reason, the
 * removal calls it off.
 */
export const getRemovalBlock = (
  running:
    | { isLoading: boolean; isRunning: boolean; isLaunching?: boolean }
    | undefined,
): RemovalBlock | undefined => {
  if (running?.isRunning) {
    return 'running';
  }

  if (running?.isLaunching) {
    return 'launching';
  }

  return running?.isLoading ? 'removing' : undefined;
};

/** A removal keeps the instance loading too; during a launch its folder stays at hand. */
export const isBeingRemoved = (
  running: { isLoading?: boolean; isLaunching?: boolean } | undefined,
): boolean => running?.isLoading === true && !running.isLaunching;

/**
 * Applies a change of the loading flag. A launch that failed (no process, not running) and a
 * process that is already gone leave no entry behind.
 */
export const applyLoadingChange = (
  instances: RunningInstancesState,
  id: string,
  isLoading: boolean,
): RunningInstancesState => {
  const current = instances[id];

  if (current === undefined) {
    if (!isLoading) {
      return instances;
    }

    return {
      ...instances,
      [id]: { processId: undefined, isLoading: true, isRunning: false },
    };
  }

  if (!isLoading && !current.isRunning) {
    const rest = { ...instances };

    delete rest[id];

    return rest;
  }

  return { ...instances, [id]: { ...current, isLoading } };
};

/**
 * Applies the start or the end of a launch: the loading flag follows it, and a launch that is
 * over leaves what it left, as `applyLoadingChange` does.
 */
export const applyLaunchChange = (
  instances: RunningInstancesState,
  id: string,
  isLaunching: boolean,
): RunningInstancesState => {
  const next = applyLoadingChange(instances, id, isLaunching);
  const entry = next[id];

  if (entry === undefined) {
    return next;
  }

  const { isLaunching: _previous, ...rest } = entry;

  return { ...next, [id]: isLaunching ? { ...rest, isLaunching } : rest };
};

/**
 * The store of running instances. A store setter merges an object into the state, so a
 * removed entry would stay; reconcile replaces the map and drops the keys that are gone.
 */
export const createRunningInstancesStore = () => {
  const [state, setState] = createStore<RunningInstancesContextValue[0]>({
    instances: {},
  });

  const apply = (
    change: (instances: RunningInstancesState) => RunningInstancesState,
  ) => {
    setState((draft) => {
      // The draft already holds writes queued earlier in this tick.
      reconcile(change(snapshot(draft.instances)))(draft.instances);
    });
  };

  return {
    state,
    applyProcessUpdate: (update: RunningProcessUpdate) =>
      apply((instances) => applyRunningProcessUpdate(instances, update)),
    applyProcessSnapshot: (
      processes: {
        instanceId: string;
        processId: string;
        adopted?: boolean;
      }[],
    ) => apply((instances) => applyProcessSnapshot(instances, processes)),
    applyLoadingChange: (id: string, isLoading: boolean) =>
      apply((instances) => applyLoadingChange(instances, id, isLoading)),
    applyLaunchChange: (id: string, isLaunching: boolean) =>
      apply((instances) => applyLaunchChange(instances, id, isLaunching)),
  };
};

/**
 * Whether the game or the launch seen earlier still goes on. `processId` is the one it had
 * then, or none for a launch that had no game yet.
 */
export const isSameRun = (
  processId: string | undefined,
  current:
    | {
        processId?: string;
        isLoading: boolean;
        isRunning: boolean;
        isLaunching?: boolean;
      }
    | undefined,
): boolean =>
  current !== undefined &&
  (current.isRunning || current.isLoading || current.isLaunching === true) &&
  (processId === undefined || current.processId === processId);
