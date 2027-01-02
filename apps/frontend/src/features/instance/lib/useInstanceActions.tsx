import { flush } from 'solid-js';

import { useRequireAccount } from '@/features/account';
import { useTranslation } from '@/shared/i18n';

import type { Instance } from '../model/instance';

import { useLaunchInstance, useStopInstance } from '../api/instanceLaunch';
import { useRemoveInstance } from '../api/instanceQueries';
import { useRemovalQueueContext } from '../model/removalQueueContext';
import {
  getLaunchControl,
  getRemovalBlock,
  isStoppable,
  type RemovalBlock,
} from '../model/runningInstances';
import { useRunningInstancesContext } from '../model/runningInstancesContext';
import { showRemovalBlocked } from '../ui/showRemovalBlocked';

/** Of all the buttons: a card and its menu must not both go on from one look at the accounts. */
const askingForAccount = new Set<string>();

export const useInstanceActions = () => {
  const [, { get: getRunningInstance, setIsLoading, refresh }] =
    useRunningInstancesContext();

  const launchMutation = useLaunchInstance();
  const { mutate: stopInstance } = useStopInstance();
  const { mutate: removeInstance } = useRemoveInstance();

  const requireAccount = useRequireAccount();

  const [{ t }] = useTranslation();

  const queue = useRemovalQueueContext();

  const canLaunch = (instance: Instance) =>
    getLaunchControl(instance.installStage, getRunningInstance(instance.id)) ===
      'play' &&
    !queue.isPending(instance.id) &&
    !launchMutation.isPending;

  // One that waits in a removal of several counts as being removed already.
  const getRunningOrWaiting = (id: Instance['id']) =>
    queue.isPending(id)
      ? { isLoading: true, isRunning: false }
      : getRunningInstance(id);

  const removalBlock = (instance: Instance): RemovalBlock | undefined =>
    getRemovalBlock(getRunningOrWaiting(instance.id));

  /** `returnTo` takes the focus back from the accounts menu, shown when there is no account. */
  const launch = async (
    instance: Instance,
    returnTo: () => HTMLElement | undefined,
  ) => {
    // Until the backend tells that this launch began, a second click must not start one more.
    if (!canLaunch(instance) || askingForAccount.has(instance.id)) {
      return;
    }

    askingForAccount.add(instance.id);

    try {
      await requireAccount({
        instanceName: instance.name,
        returnTo,
        // Asked again: it may run much later, once an account is added.
        onAccount: () => {
          if (canLaunch(instance)) {
            // The backend tells that the launch has begun and that it is over.
            void launchMutation.mutate(instance.id);
          }
        },
      });
    } finally {
      askingForAccount.delete(instance.id);
    }
  };

  /** Stops the game of the instance, or calls its launch off while it has no game yet. */
  const stop = async (instance: Instance) => {
    if (!isStoppable(getRunningInstance(instance.id))) {
      return;
    }

    try {
      await stopInstance(instance.id);
    } catch {
      /* empty */
    }
  };

  // The events that follow close the toast; the list is asked in case they were missed.
  const stopBlockingGame = async (instance: Instance) => {
    await stop(instance);
    await refresh();
  };

  /** Tells why a removal that cannot go on is refused; false when it may be asked for. */
  const notifyRemovalBlocked = (instance: Instance): boolean => {
    if (removalBlock(instance) === undefined) {
      return false;
    }

    showRemovalBlocked({
      instance,
      getRunning: getRunningOrWaiting,
      onStop: () => void stopBlockingGame(instance),
      t,
    });
    return true;
  };

  const remove = async (instance: Instance) => {
    // The game may have started while the removal was being confirmed.
    if (notifyRemovalBlocked(instance)) {
      return;
    }

    setIsLoading(instance.id, true);
    // `mutate` holds writes queued before it: without flush the card shows loading, and the
    // question closes, only once the removal ends.
    flush();

    try {
      await removeInstance(instance.id);
    } catch {
      // The game may have started behind the UI's back; the mutation shows the error.
      await refresh();
    }

    setIsLoading(instance.id, false);
  };

  return {
    launch,
    stop,
    remove,
    removalBlock,
    notifyRemovalBlocked,
  };
};
