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

  /** The last failure of each instance, until the next launch. */
  const failures = new Map<Instance['id'], unknown>();

  useEventListener(instanceEvents.instanceEventDto, (e) => {
    const { event, instanceId } = e.payload;

    if (event === 'launch_started' || event === 'removed') {
      failures.delete(instanceId);
      closePackUpdateFailed(instanceId);
    }
  });

  const showFailure = async (id: Instance['id'], err: unknown) => {
    const downloads = getManualDownloads(err);
    const instanceName = await nameOf(id);

    if (failures.get(id) !== err) {
      return;
    }

    showPackUpdateFailed({
      instanceId: id,
      instanceName,
      err,
      onShowDownloads:
        downloads && (() => void showDownloads(id, err, downloads)),
      t,
    });
  };

  const showDownloads = async (
    id: Instance['id'],
    err: unknown,
    downloads: ManualDownloads,
  ) => {
    // It would lie over the window in a small one.
    closePackUpdateFailed(id);

    const isContinued = await askForDownloads(id, downloads, () => {
      void updateInstance({ id });
    });

    // While the game runs there is no going on yet: the toast is the way back to the files.
    if (!isContinued) {
      void showFailure(id, err);
    }
  };

  useEventListener(instanceEvents.packUpdateFailedEventDto, (e) => {
    const { instanceId, error } = e.payload;

    failures.set(instanceId, error);
    void showFailure(instanceId, error);
  });
};
