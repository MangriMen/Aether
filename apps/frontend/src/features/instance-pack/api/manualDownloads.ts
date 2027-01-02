import { useMutation } from '@tanstack/solid-query';

import { showError } from '@/features/errors';
import { applicationCommands, instanceCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';

import {
  getDownloadFolder,
  type ManualDownload,
} from '../model/manualDownloads';

/** Opens the folder a file goes to, or that of the instance while it does not have such a folder. */
export const useOpenDownloadFolder = () => {
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: async ({
      instanceId,
      path,
    }: Pick<ManualDownload, 'path'> & { instanceId: string }) => {
      const instanceDir = await instanceCommands.getDir(instanceId);

      await applicationCommands
        .revealInExplorer(getDownloadFolder(instanceDir, path), true)
        .catch(() => applicationCommands.revealInExplorer(instanceDir, true));
    },
    onError: (err) => {
      showError({
        title: t('common.revealInExplorerError'),
        err,
        t,
        persistent: false,
      });
    },
  }));
};
