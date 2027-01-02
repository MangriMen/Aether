import { useMutation } from '@tanstack/solid-query';

import { isCancelledError, showError } from '@/features/errors';
import {
  getManualDownloads,
  useAskForDownloads,
  useUpdateInstance,
} from '@/features/instance-pack';
import { instanceCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';

export const useImportInstance = () => {
  const [{ t }] = useTranslation();
  const askForDownloads = useAskForDownloads();
  const { mutate: updateInstance } = useUpdateInstance();

  return useMutation(() => ({
    mutationFn: instanceCommands.import,
    onError: (err, { optionalFiles }) => {
      if (isCancelledError(err)) {
        return;
      }

      const downloads = getManualDownloads(err);
      const id = downloads?.instanceId;

      // Without an instance there is nowhere to put the files, and nothing to go on with.
      if (downloads && id) {
        void askForDownloads(id, downloads).then((isContinued) => {
          if (isContinued) {
            void updateInstance({
              id,
              optionalFiles: optionalFiles ?? undefined,
            });
          }
        });

        return;
      }

      showError({
        title: t('instance.importError'),
        err,
        t,
      });
    },
  }));
};

/** What of a pack the user may leave out of its import. */
export const useListSourceOptionalFiles = () => {
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: async (source: {
      pluginId: string;
      importerId: string;
      path: string;
    }) => {
      const { files } = await instanceCommands.listOptionalFilesOfSource(
        source.pluginId,
        source.importerId,
        source.path,
      );

      return files;
    },
    onError: (err) => {
      showError({ title: t('instance.importError'), err, t });
    },
  }));
};
