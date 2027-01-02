import { useInstanceName } from '@/features/instance';
import { instanceEvents, useEventListener } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';

import {
  closePackUpdateFailed,
  showPackUpdateFailed,
} from '../ui/showPackUpdateFailed';

/** Tells why a launch went on without the update of the pack. */
export const usePackUpdateFailedListener = () => {
  const [{ t }] = useTranslation();
  const nameOf = useInstanceName();

  useEventListener(instanceEvents.instanceEventDto, (e) => {
    const { event, instanceId } = e.payload;

    if (event === 'launch_started' || event === 'removed') {
      closePackUpdateFailed(instanceId);
    }
  });

  useEventListener(instanceEvents.packUpdateFailedEventDto, (e) => {
    const { instanceId, error } = e.payload;

    void nameOf(instanceId).then((instanceName) => {
      showPackUpdateFailed({ instanceId, instanceName, err: error, t });
    });
  });
};
