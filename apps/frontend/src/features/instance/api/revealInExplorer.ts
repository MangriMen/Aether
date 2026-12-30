import { useMutation, useQueryClient } from '@tanstack/solid-query';

import { showError } from '@/features/errors';
import { applicationCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';

import { instanceQueries } from './instanceCache';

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
        persistent: false,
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
          ...instanceQueries.dir(id),
          staleTime: Infinity,
        });
      } catch (err) {
        showError({
          title: t('common.revealInExplorerError'),
          err,
          t,
          persistent: false,
        });

        throw err;
      }

      // Its own error is shown by `useRevealInExplorer`.
      await reveal.mutate({ path });
    },
  }));
};
