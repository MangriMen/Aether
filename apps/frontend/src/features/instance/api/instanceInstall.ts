import { useMutation, useQueryClient } from '@tanstack/solid-query';

import { isCancelledError, showError } from '@/features/errors';
import { instanceCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';

import { instanceKeys } from './instanceQueryKeys';
import { useInstanceName } from './useInstanceName';

export const useInstallInstance = () => {
  const [{ t }] = useTranslation();
  const nameOf = useInstanceName();

  return useMutation(() => ({
    mutationFn: ({ id, force }: { id: string; force?: boolean }) =>
      instanceCommands.install(id, force ?? false),
    onError: (err, { id }) => {
      if (isCancelledError(err)) {
        return;
      }

      void nameOf(id).then((name) => {
        showError({
          title: t('instance.installError', { name }),
          err,
          t,
        });
      });
    },
  }));
};

export const useUpdateInstance = () => {
  const [{ t }] = useTranslation();
  const nameOf = useInstanceName();

  const queryClient = useQueryClient();

  return useMutation(() => ({
    // Without a version, the update picks one itself.
    mutationFn: ({ id, version }: { id: string; version?: string }) =>
      instanceCommands.update(id, version ?? null),
    // An update can leave the recorded version as it was, and so the key of the check.
    onSettled: (_data, _err, { id }) => {
      void queryClient.invalidateQueries({
        queryKey: instanceKeys.packUpdates(id),
      });
    },
    onError: (err, { id }) => {
      if (isCancelledError(err)) {
        return;
      }

      void nameOf(id).then((name) => {
        showError({
          title: t('instance.updateError', { name }),
          err,
          t,
        });
      });
    },
  }));
};
