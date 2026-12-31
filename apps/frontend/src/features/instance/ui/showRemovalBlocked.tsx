import type { TFunction } from '@/shared/i18n';

import { closeToast, showToast } from '@/shared/ui-kit';

import type { Instance } from '../model/instance';
import type { RunningInstancesContextValue } from '../model/runningInstancesContext';

import { getRemovalBlock } from '../model/runningInstances';
import { RemovalBlockedStopButton } from './RemovalBlockedStopButton';

/** The toast last shown for each instance. */
const shown = new Map<Instance['id'], number>();

export interface ShowRemovalBlockedParams {
  instance: Instance;
  getRunning: RunningInstancesContextValue[1]['get'];
  onStop: () => void;
  t: TFunction;
}

/**
 * Tells why the instance cannot be removed, for as long as its game, launch or removal goes
 * on. A repeated attempt brings a new toast in place of the old one, so that it is seen.
 */
export const showRemovalBlocked = ({
  instance,
  getRunning,
  onStop,
  t,
}: ShowRemovalBlockedParams) => {
  const current = () => getRunning(instance.id);
  const processId = current()?.processId;
  const previous = shown.get(instance.id);

  if (previous !== undefined) {
    closeToast(previous);
  }

  // Once the game is over the toast keeps its last text while it leaves.
  let block = getRemovalBlock(current());
  const latestBlock = () => (block = getRemovalBlock(current()) ?? block);

  // Functions, so that the toast owns what they create: this runs outside any component.
  const id = showToast({
    title: () => (
      <span class='line-clamp-2'>
        {t('instance.failedToRemove', { name: instance.name })}
      </span>
    ),
    description: () => {
      const reason = latestBlock();

      if (reason === 'removing') {
        return t('instance.instanceSettings.removeBlocked.removing');
      }

      return reason === 'launching'
        ? t('instance.removeWhileLaunching')
        : t('instance.stopToDelete');
    },
    action: () => (
      <RemovalBlockedStopButton
        current={current}
        processId={processId}
        onStop={onStop}
        onEnd={() => closeToast(id)}
        hasNothingToStop={latestBlock() === 'removing'}
        t={t}
      />
    ),
    variant: 'destructive',
  });

  shown.set(instance.id, id);
};
