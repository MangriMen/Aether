import { useMutation } from '@tanstack/solid-query';

import { isCancelledError, showError } from '@/features/errors';
import { instanceCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';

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

  return useMutation(() => ({
    mutationFn: (id: string) => instanceCommands.update(id),
    onError: (err, id) => {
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
