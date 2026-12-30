import { onFlush } from 'solid-js';

import { useRequireAccount } from '@/features/account';
import { useTranslation } from '@/shared/i18n';
import { Button, closeToast, showToast } from '@/shared/ui-kit';

import type { Instance } from '../model/instance';

import { useLaunchInstance, useStopInstance } from '../api/instanceLaunch';
import { useRemoveInstance } from '../api/instanceQueries';
import {
  getLaunchControl,
  getRemovalBlock,
  isStoppable,
  type RemovalBlock,
} from '../model/runningInstances';
import { useRunningInstancesContext } from '../model/runningInstancesContext';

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

  const canLaunch = (instance: Instance) =>
    getLaunchControl(instance.installStage, getRunningInstance(instance.id)) ===
      'play' && !launchMutation.isPending;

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

  const showRemovalBlocked = (instance: Instance, block: RemovalBlock) => {
    // Stops the game, or calls the launch off while it has no game yet.
    const handleStop = async (e: MouseEvent) => {
      e.stopPropagation();
      await stop(instance);

      if (block === 'running') {
        await refresh();
      }

      closeToast(id);
    };

    // Functions, so that the toast owns what they create: this runs outside any component.
    const id = showToast({
      title: () => (
        <span class='line-clamp-2'>
          {t('instance.failedToRemove', { name: instance.name })}
        </span>
      ),
      description: () =>
        block === 'running'
          ? t('instance.stopToDelete')
          : t('instance.removeWhileLaunching'),
      action: () => (
        <Button
          class='mt-1 w-full'
          variant='secondary'
          onClick={handleStop}
          children={t('instance.stop')}
        />
      ),
      variant: 'destructive',
      // It tells about this moment: left up, its button would stop a later game.
      persistent: false,
    });
  };

  /** Tells why a removal that cannot go on is refused; false when it may be asked for. */
  const notifyRemovalBlocked = (instance: Instance): boolean => {
    const block = getRemovalBlock(getRunningInstance(instance.id));

    if (block === undefined) {
      return false;
    }

    showRemovalBlocked(instance, block);
    return true;
  };

  const remove = async (instance: Instance) => {
    // The game may have started while the removal was being confirmed.
    if (notifyRemovalBlocked(instance)) {
      return;
    }

    // `mutate` holds writes queued before it: without onFlush the card shows loading only once the removal ends.
    onFlush(() => setIsLoading(instance.id, true));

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
    notifyRemovalBlocked,
  };
};
