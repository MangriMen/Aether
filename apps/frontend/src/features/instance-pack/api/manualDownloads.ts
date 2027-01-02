import { useMutation } from '@tanstack/solid-query';

import { useShowRevealError, type Instance } from '@/features/instance';
import { applicationCommands, instanceCommands } from '@/platform/ipc';

import {
  getDownloadFolder,
  type ManualDownload,
} from '../model/manualDownloads';

/** Opens the folder a file goes to, or that of the instance while it does not have such a folder. */
export const useOpenDownloadFolder = () => {
  const showRevealError = useShowRevealError();

  return useMutation(() => ({
    mutationFn: async ({
      instanceId,
      path,
    }: {
      instanceId: Instance['id'];
      path: ManualDownload['path'];
    }) => {
      const instanceDir = await instanceCommands.getDir(instanceId);

      await applicationCommands
        .revealInExplorer(getDownloadFolder(instanceDir, path), true)
        .catch(() => applicationCommands.revealInExplorer(instanceDir, true));
    },
    onError: showRevealError,
  }));
};
