import { useInstanceName } from '@/features/instance';
import { instanceEvents, useEventListener } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';

import { useAskedPackUpdate } from '../lib/useAskedPackUpdate';
import { useIsGameOn } from '../lib/useIsGameOn';
import { getWaitingGame, setWaitingGame } from '../model/waitingGame';
import {
  forgetPackGameWaiting,
  showPackGameWaiting,
} from '../ui/showPackGameWaiting';

/** Offers the update of a pack for another game than its instance has: a launch does not install it. */
export const usePackGameWaitingListener = () => {
  const [{ t }] = useTranslation();
  const nameOf = useInstanceName();
  // An install is left to the backend, which refuses the update then.
  const isGameOn = useIsGameOn();
  const { updatePack, listingFor } = useAskedPackUpdate();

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

    // An update may have ended while the user was asked about this one.
    const isStillWaiting = () => getWaitingGame(instanceId) === game;

    void nameOf(instanceId).then((instanceName) => {
      // Forgotten, or told anew, while the name was asked for.
      if (!isStillWaiting()) {
        return;
      }

      showPackGameWaiting({
        instanceId,
        instanceName,
        game,
        isBlocked: () => isGameOn(instanceId),
        isListing: () => listingFor(instanceId) !== undefined,
        onUpdate: () => void updatePack(instanceId, isStillWaiting),
        t,
      });
    });
  });
};
