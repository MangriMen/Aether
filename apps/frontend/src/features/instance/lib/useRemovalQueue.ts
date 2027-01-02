import { useQueryClient } from '@tanstack/solid-query';
import { createSignal, flush, onCleanup } from 'solid-js';

import { isLauncherError } from '@/features/errors';
import { instanceCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import { invalidateAnew } from '@/shared/query';

import type {
  RemovalProgress,
  RemovalQueue,
} from '../model/removalQueueContext';

import { instanceCache } from '../api/instanceCache';
import { instanceKeys } from '../api/instanceQueryKeys';
import { isSameBroken, type RemovalTarget } from '../model/removalPlan';
import { markInstanceRemoved } from '../model/removedInstances';
import { getRemovalBlock } from '../model/runningInstances';
import { useRunningInstancesContext } from '../model/runningInstancesContext';
import {
  showRemovalResult,
  type RemovalFailure,
} from '../ui/showRemovalResult';

/** `gone`: it is no longer what was asked about. `stopped`: stopped before it began. */
type Outcome = 'removed' | 'gone' | 'stopped' | RemovalFailure;

const isNotFound = (error: unknown) =>
  isLauncherError(error) &&
  error.type === 'instance' &&
  error.payload.code === 'NOT_FOUND';

/**
 * What has become of the one asked about: `changed` is when its id is now of something else, or
 * of it in another state. Asked of the backend: a list on screen may be behind.
 */
const lookUp = async (
  target: RemovalTarget,
): Promise<'same' | 'changed' | 'gone'> => {
  if (target.isBroken) {
    const broken = await instanceCommands.listBroken();

    if (broken.some((other) => isSameBroken(target, other))) {
      return 'same';
    }

    if (broken.some((other) => other.id === target.id)) {
      return 'changed';
    }
  }

  try {
    const instance = await instanceCommands.get(target.id);

    return !target.isBroken && instance.created === target.created
      ? 'same'
      : 'changed';
  } catch (error) {
    if (isNotFound(error)) {
      return 'gone';
    }

    throw error;
  }
};

/**
 * Removes instances one after another, each by the command for one, so that one that fails
 * leaves the others to be removed.
 */
export const useRemovalQueue = (): RemovalQueue => {
  const [, { get, setIsLoading, refresh }] = useRunningInstancesContext();
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();

  const [progress, setProgress] = createSignal<RemovalProgress>();
  const [pending, setPending] = createSignal<ReadonlySet<string>>(new Set());

  // Plain ones beside the signals: a signal written is not read back until a flush.
  const waiting = new Set<string>();
  const listeners = new Set<() => () => void>();
  let isActive = false;
  let isStopped = false;
  /** The one at its turn: "Stop" does not take it back. */
  let current: string | undefined;

  // With the app torn down nothing shows the queue or stops it: the rest is not removed.
  onCleanup(() => {
    isStopped = true;
  });

  const publishPending = () => {
    setPending(new Set(waiting));
    flush();
  };

  const removeOne = async (target: RemovalTarget): Promise<Outcome> => {
    const { id, name } = target;

    try {
      const found = await lookUp(target);

      if (found === 'gone') {
        return 'gone';
      }

      // "Stop" may have been pressed during the look.
      if (isStopped) {
        return 'stopped';
      }

      if (found === 'changed') {
        return { name, block: 'changed' };
      }

      // The game may have started, or a launch begun, since the question.
      const block = getRemovalBlock(get(id));

      if (block === 'running' || block === 'launching') {
        return { name, block };
      }

      try {
        setIsLoading(id, true);
        flush();

        await (target.isBroken
          ? instanceCommands.removeBroken(id)
          : instanceCommands.remove(id));
      } finally {
        setIsLoading(id, false);
      }

      markInstanceRemoved(id);
      return 'removed';
    } catch (error) {
      logError(`Failed to remove instance ${id}:`, error);
      // The game may have started behind the UI's back.
      await refresh();

      return { name, error };
    } finally {
      // After a failure too: its files may be gone while its record stays.
      instanceCache.invalidate.data(queryClient, id);
    }
  };

  const run = async (targets: readonly RemovalTarget[]) => {
    const failures: RemovalFailure[] = [];
    let removed = 0;
    let total = targets.length;

    try {
      publishPending();

      for (const target of targets) {
        if (isStopped) {
          break;
        }

        setProgress({
          current: removed + failures.length + 1,
          total,
          isStopping: false,
        });
        flush();

        current = target.id;

        const outcome = await removeOne(target);

        if (outcome === 'removed') {
          removed += 1;
        } else if (outcome === 'gone') {
          total -= 1;
        } else if (outcome !== 'stopped') {
          failures.push(outcome);
        }

        waiting.delete(target.id);
        publishPending();
      }

      // What is left on screen at the end is what is left.
      await invalidateAnew(queryClient, { queryKey: instanceKeys.list() });
    } finally {
      // The plain state first: a throw below is not to leave the queue busy.
      waiting.clear();
      isActive = false;

      const after = [...listeners].map((listener) => listener());

      setProgress(undefined);
      publishPending();
      after.forEach((restore) => restore());
    }

    if (total > 0) {
      showRemovalResult({ removed, total, failures }, t);
    }
  };

  return {
    progress,
    isPending: (id) => pending().has(id),
    start: (targets) => {
      if (isActive || targets.length === 0) {
        return;
      }

      isActive = true;
      isStopped = false;
      targets.forEach(({ id }) => waiting.add(id));

      void run(targets).catch(logError);
    },
    stop: () => {
      if (!isActive) {
        return;
      }

      isStopped = true;
      setProgress((was) => was && { ...was, isStopping: true });

      // Those left out wait for nothing: they may be launched and removed again.
      for (const id of waiting) {
        if (id !== current) {
          waiting.delete(id);
        }
      }

      publishPending();
    },
    onEnd: (listener) => {
      listeners.add(listener);

      return () => listeners.delete(listener);
    },
  };
};
