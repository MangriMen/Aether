import { useInstanceName, type Instance } from '@/features/instance';
import { instanceEvents, useEventListener } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';

import { useAskForDownloads } from '../lib/useAskForDownloads';
import {
  getManualDownloads,
  type ManualDownloads,
} from '../model/manualDownloads';
import {
  closePackUpdateFailed,
  showPackUpdateFailed,
} from '../ui/showPackUpdateFailed';
import { useUpdateInstance } from './updateInstance';

/** Tells why a launch went on without the update of the pack. */
export const usePackUpdateFailedListener = () => {
  const [{ t }] = useTranslation();
  const nameOf = useInstanceName();
  const askForDownloads = useAskForDownloads();
  const { mutate: updateInstance } = useUpdateInstance();

  const updateOnceDownloaded = async (
    id: Instance['id'],
    downloads: ManualDownloads,
  ) => {
    if (await askForDownloads(id, downloads)) {
      void updateInstance({ id });
    }
  };

  useEventListener(instanceEvents.instanceEventDto, (e) => {
    const { event, instanceId } = e.payload;

    if (event === 'launch_started' || event === 'removed') {
      closePackUpdateFailed(instanceId);
    }
  });

  useEventListener(instanceEvents.packUpdateFailedEventDto, (e) => {
    const { instanceId, error } = e.payload;
    const downloads = getManualDownloads(error);

    void nameOf(instanceId).then((instanceName) => {
      showPackUpdateFailed({
        instanceId,
        instanceName,
        err: error,
        onShowDownloads:
          downloads && (() => void updateOnceDownloaded(instanceId, downloads)),
        t,
      });
    });
  });
};
