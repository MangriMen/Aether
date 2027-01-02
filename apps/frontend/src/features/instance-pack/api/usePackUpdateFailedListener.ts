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

  useEventListener(instanceEvents.instanceEventDto, (e) => {
    const { event, instanceId } = e.payload;

    if (event === 'launch_started' || event === 'removed') {
      closePackUpdateFailed(instanceId);
    }
  });

  const showDownloads = (id: Instance['id'], downloads: ManualDownloads) => {
    // The window tells all the toast does, and a small one would lie under it.
    closePackUpdateFailed(id);

    void askForDownloads(id, downloads, () => {
      void updateInstance({ id });
    });
  };

  useEventListener(instanceEvents.packUpdateFailedEventDto, (e) => {
    const { instanceId, error } = e.payload;
    const downloads = getManualDownloads(error);

    void nameOf(instanceId).then((instanceName) => {
      showPackUpdateFailed({
        instanceId,
        instanceName,
        err: error,
        onShowDownloads:
          downloads && (() => showDownloads(instanceId, downloads)),
        t,
      });
    });
  });
};
