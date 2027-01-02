import {
  getLaunchControl,
  useInstanceName,
  useRunningInstancesContext,
  type Instance,
} from '@/features/instance';
import { instanceEvents, useEventListener } from '@/platform/ipc';
import { askConfirmation } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';

import {
  describePluginUpdate,
  getWaitingGame,
  setWaitingGame,
  type WaitingGame,
} from '../model/waitingGame';
import {
  forgetPackGameWaiting,
  showPackGameWaiting,
} from '../ui/showPackGameWaiting';
import { useUpdateInstance } from './updateInstance';

/** Offers the update of a pack that has moved to another game, which a launch does not install. */
export const usePackGameWaitingListener = () => {
  const [{ t }] = useTranslation();
  const [, { get: getRunning }] = useRunningInstancesContext();
  const nameOf = useInstanceName();
  const { mutate: updateInstance } = useUpdateInstance();

  // An install is left to the backend, which refuses the update then.
  const isBlocked = (id: Instance['id']) =>
    getLaunchControl('installed', getRunning(id)) !== 'play';

  const updateOnceAllowed = async (id: Instance['id'], game: WaitingGame) => {
    const allowed = await askConfirmation({
      header: t('instance.instanceSettings.updateTitle'),
      description: describePluginUpdate(t, game),
      allow: t('common.update'),
      deny: t('common.cancel'),
      destructive: true,
      hasParagraphs: true,
    });

    // While the question was open, a launch may have begun, or an update have ended.
    if (allowed && !isBlocked(id) && getWaitingGame(id) === game) {
      void updateInstance({ id });
    }
  };

  useEventListener(instanceEvents.instanceEventDto, (e) => {
    const { event, instanceId } = e.payload;

    // The plugin tells again in the launch whether the pack still waits.
    if (event === 'launch_started' || event === 'removed') {
      forgetPackGameWaiting(instanceId);
    }
  });

  useEventListener(instanceEvents.packGameWaitingEventDto, (e) => {
    const { instanceId, gameVersion, modLoader } = e.payload;
    const game = { gameVersion, modLoader };

    setWaitingGame(instanceId, game);

    void nameOf(instanceId).then((instanceName) => {
      // Forgotten, or told anew, while the name was asked for.
      if (getWaitingGame(instanceId) !== game) {
        return;
      }

      showPackGameWaiting({
        instanceId,
        instanceName,
        game,
        isBlocked: () => isBlocked(instanceId),
        onUpdate: () => void updateOnceAllowed(instanceId, game),
        t,
      });
    });
  });
};
