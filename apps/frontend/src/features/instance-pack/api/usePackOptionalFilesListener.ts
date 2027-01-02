import { useInstanceName } from '@/features/instance';
import { instanceEvents, useEventListener } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';

import { useAskedPackUpdate } from '../lib/useAskedPackUpdate';
import { useIsGameOn } from '../lib/useIsGameOn';
import {
  closeOptionalFilesTaken,
  showOptionalFilesTaken,
} from '../ui/showOptionalFilesTaken';

/** Offers the choice between the optional files a launch took without asking. */
export const usePackOptionalFilesListener = () => {
  const [{ t }] = useTranslation();
  const isGameOn = useIsGameOn();
  const nameOf = useInstanceName();
  const { chooseOptionalFiles, listingFor } = useAskedPackUpdate();

  useEventListener(instanceEvents.instanceEventDto, (e) => {
    const { event, instanceId } = e.payload;

    if (event === 'launch_started' || event === 'removed') {
      closeOptionalFilesTaken(instanceId);
    }
  });

  useEventListener(instanceEvents.packOptionalFilesEventDto, (e) => {
    const { instanceId, count } = e.payload;

    void nameOf(instanceId).then((instanceName) => {
      showOptionalFilesTaken({
        instanceId,
        instanceName,
        count,
        isBlocked: () => isGameOn(instanceId),
        isListing: () => listingFor(instanceId) !== undefined,
        onChoose: () => void chooseOptionalFiles(instanceId),
        t,
      });
    });
  });
};
