import { useMutation, useQueryClient } from '@tanstack/solid-query';

import { showError } from '@/features/errors';
import { applicationCommands, instanceCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';

import { instanceKeys } from './instanceQueryKeys';

export const useRevealInExplorer = () => {
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: ({ path, exact }: { path: string; exact?: boolean }) =>
      applicationCommands.revealInExplorer(path, exact ?? true),
    onError: (err) => {
      showError({
        title: t('common.revealInExplorerError'),
        err,
        t,
      });
    },
  }));
};

/** Reveals the folder of an instance; the path is asked for on the click, not for every card. */
export const useRevealInstanceDir = () => {
  const queryClient = useQueryClient();
  const reveal = useRevealInExplorer();

  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: async (id: string) => {
      let path: string;

      try {
        path = await queryClient.fetchQuery({
          queryKey: [...instanceKeys.dir(id)],
          queryFn: () => instanceCommands.getDir(id),
          staleTime: Infinity,
        });
      } catch (err) {
        showError({
          title: t('common.revealInExplorerError'),
          err: err as Error,
          t,
        });

        throw err;
      }

      // Its own error is shown by `useRevealInExplorer`.
      await reveal.mutate({ path });
    },
  }));
};
