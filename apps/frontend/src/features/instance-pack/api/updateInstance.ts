import { useMutation, useQueryClient } from '@tanstack/solid-query';

import { isCancelledError, showError } from '@/features/errors';
import {
  instanceKeys,
  useInstanceName,
  type Instance,
} from '@/features/instance';
import { instanceCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';

import type { OptionalFilesChoice } from '../model/optionalFiles';

import { useAskForDownloads } from '../lib/useAskForDownloads';
import { getManualDownloads } from '../model/manualDownloads';
import { closeOptionalFilesTaken } from '../ui/showOptionalFilesTaken';
import { showPackFilesLeft } from '../ui/showPackFiles';
import {
  closePackGameWaiting,
  forgetPackGameWaiting,
} from '../ui/showPackGameWaiting';
import { closePackUpdateFailed } from '../ui/showPackUpdateFailed';

export type UpdateInstanceParams = {
  id: Instance['id'];
  /** Without one, the update picks it itself. */
  version?: string;
  /** Without it the user was not asked: what they chose before stays. */
  optionalFiles?: OptionalFilesChoice;
};

export const useUpdateInstance = () => {
  const [{ t }] = useTranslation();
  const nameOf = useInstanceName();
  const askForDownloads = useAskForDownloads();

  const queryClient = useQueryClient();

  const updateAgain = (params: UpdateInstanceParams): void => {
    void update.mutate(params);
  };

  const update = useMutation(() => ({
    mutationFn: ({ id, version, optionalFiles }: UpdateInstanceParams) =>
      instanceCommands.update(id, version ?? null, optionalFiles ?? null),
    // Wherever it was started from, a second one is not to be offered meanwhile, and how the
    // last one failed is out of date.
    onMutate: ({ id }) => {
      closePackGameWaiting(id);
      closePackUpdateFailed(id);
      closeOptionalFilesTaken(id);
    },
    onSuccess: (filesToChoose, { id }) => {
      forgetPackGameWaiting(id);

      if (filesToChoose === 0) {
        return;
      }

      void nameOf(id).then((instanceName) => {
        showPackFilesLeft({
          instanceId: id,
          instanceName,
          count: filesToChoose,
          t,
        });
      });
    },
    onSettled: (_data, _err, { id }) => {
      // An update can leave the recorded version as it was, and so the key of the check.
      void queryClient.invalidateQueries({
        queryKey: instanceKeys.packUpdates(id),
      });
      void queryClient.invalidateQueries({
        queryKey: instanceKeys.packFiles(id),
      });
    },
    onError: (err, params) => {
      if (isCancelledError(err)) {
        return;
      }

      const downloads = getManualDownloads(err);

      if (downloads) {
        void askForDownloads(params.id, downloads).then((isContinued) => {
          if (isContinued) {
            updateAgain(params);
          }
        });

        return;
      }

      void nameOf(params.id).then((name) => {
        showError({
          title: t('instance.updateError', { name }),
          err,
          t,
        });
      });
    },
  }));

  return update;
};
