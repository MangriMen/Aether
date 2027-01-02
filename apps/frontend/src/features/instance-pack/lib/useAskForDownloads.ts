import { useInstanceName, type Instance } from '@/features/instance';

import type { ManualDownloads } from '../model/manualDownloads';

import { showManualDownloads } from '../ui/showManualDownloads';

/**
 * Sends the user for the files an install of a pack stopped at. `onContinue` is called once they
 * have them: an update of the instance goes on with that install.
 */
export const useAskForDownloads = () => {
  const nameOf = useInstanceName();

  return async (
    instanceId: Instance['id'],
    { files, details }: ManualDownloads,
    onContinue: () => void,
  ) => {
    const isContinued = await showManualDownloads({
      instanceId,
      instanceName: await nameOf(instanceId),
      files,
      details,
    });

    if (isContinued) {
      onContinue();
    }

    return isContinued;
  };
};
