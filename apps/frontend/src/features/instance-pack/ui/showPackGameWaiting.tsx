import type { Instance } from '@/features/instance';
import type { TFunction } from '@/shared/i18n';

import { Button, closeToast, showToast } from '@/shared/ui-kit';

import {
  formatGame,
  setWaitingGame,
  type WaitingGame,
} from '../model/waitingGame';

/** The toast each instance has up: the next launch and the update make it out of date. */
const toasts = new Map<Instance['id'], number>();

export const closePackGameWaiting = (instanceId: Instance['id']) => {
  const toast = toasts.get(instanceId);

  if (toast !== undefined) {
    toasts.delete(instanceId);
    closeToast(toast);
  }
};

/** The pack waits on no game any more, or it is not known whether it does. */
export const forgetPackGameWaiting = (instanceId: Instance['id']) => {
  setWaitingGame(instanceId, undefined);
  closePackGameWaiting(instanceId);
};

export interface ShowPackGameWaitingParams {
  instanceId: Instance['id'];
  instanceName: string;
  game: WaitingGame;
  /** The game runs or something is installed: no update can begin. */
  isBlocked: () => boolean;
  onUpdate: () => void;
  t: TFunction;
}

/** Stays until closed: the game covers it at first, and has to be over for the update. */
export const showPackGameWaiting = ({
  instanceId,
  instanceName,
  game,
  isBlocked,
  onUpdate,
  t,
}: ShowPackGameWaitingParams) => {
  closePackGameWaiting(instanceId);

  const id = showToast({
    title: () => t('instance.packGame.waiting', { game: formatGame(game) }),
    description: () =>
      t('instance.packGame.waitingDescription', { name: instanceName }),
    action: () => (
      <Button
        size='sm'
        variant='secondary'
        class='w-fit'
        disabled={isBlocked()}
        onClick={onUpdate}
      >
        {t('common.update')}
      </Button>
    ),
    persistent: true,
    onDismiss: () => toasts.delete(instanceId),
  });

  toasts.set(instanceId, id);
};
