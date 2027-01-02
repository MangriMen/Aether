import type { Instance } from '@/features/instance';
import type { TFunction } from '@/shared/i18n';

import { Button, showToast } from '@/shared/ui-kit';

import { createInstanceToasts } from '../lib/createInstanceToasts';
import {
  formatGame,
  setWaitingGame,
  type WaitingGame,
} from '../model/waitingGame';

/** The next launch and the update make a toast out of date. */
const toasts = createInstanceToasts(showToast);

export const closePackGameWaiting = toasts.close;

/** The pack waits on no game any more, or it is not known whether it does. */
export const forgetPackGameWaiting = (instanceId: Instance['id']) => {
  setWaitingGame(instanceId, undefined);
  closePackGameWaiting(instanceId);
};

export interface ShowPackGameWaitingParams {
  instanceId: Instance['id'];
  instanceName: string;
  game: WaitingGame;
  /** The game runs or is launched: no update can begin. */
  isBlocked: () => boolean;
  /** What the update would bring is being read. */
  isListing: () => boolean;
  onUpdate: () => void;
  t: TFunction;
}

/** Stays until closed: the game covers it at first, and has to be over for the update. */
export const showPackGameWaiting = ({
  instanceId,
  instanceName,
  game,
  isBlocked,
  isListing,
  onUpdate,
  t,
}: ShowPackGameWaitingParams) => {
  toasts.show(instanceId, {
    title: () => t('instance.packGame.waiting', { game: formatGame(game) }),
    description: () =>
      t('instance.packGame.waitingDescription', { name: instanceName }),
    action: () => (
      <Button
        size='sm'
        variant='secondary'
        class='w-fit'
        disabled={isBlocked()}
        loading={isListing()}
        onClick={onUpdate}
      >
        {t('common.update')}
      </Button>
    ),
  });
};
