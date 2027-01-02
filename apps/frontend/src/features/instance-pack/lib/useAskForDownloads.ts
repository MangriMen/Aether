import { useInstanceName, type Instance } from '@/features/instance';

import type { ManualDownloads } from '../model/manualDownloads';

import { showManualDownloads } from '../ui/showManualDownloads';

/**
 * Sends the user for the files an install of a pack stopped at. Resolves with whether an update of
 * the instance, which goes on with that install, is to begin.
 */
export const useAskForDownloads = () => {
  const nameOf = useInstanceName();

  return async (
    instanceId: Instance['id'],
    { files, details }: ManualDownloads,
  ) =>
    showManualDownloads({
      instanceId,
      instanceName: await nameOf(instanceId),
      files,
      details,
    });
};
