import { useMutation, useQueryClient } from '@tanstack/solid-query';

import { showError } from '@/features/errors';
import { applicationCommands, instanceCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';

import { instanceQueries } from './instanceCache';

export const useShowRevealError = () => {
  const [{ t }] = useTranslation();

  return (err: unknown) => {
    showError({
      title: t('common.revealInExplorerError'),
      err,
      t,
      persistent: false,
    });
  };
};

export const useRevealInExplorer = () => {
  const showRevealError = useShowRevealError();

  return useMutation(() => ({
    mutationFn: ({ path, exact }: { path: string; exact?: boolean }) =>
      applicationCommands.revealInExplorer(path, exact ?? true),
    onError: showRevealError,
  }));
};

/** Shows a content file of an instance in its folder; the core tells where it is on disk. */
export const useRevealContentFile = () => {
  const showRevealError = useShowRevealError();

  return useMutation(() => ({
    mutationFn: async (file: { id: string; contentPath: string }) => {
      const path = await instanceCommands.getContentFilePath(
        file.id,
        file.contentPath,
      );

      await applicationCommands.revealInExplorer(path, false);
    },
    onError: showRevealError,
  }));
};

/** Reveals the folder of an instance; the path is asked for on the click, not for every card. */
export const useRevealInstanceDir = () => {
  const queryClient = useQueryClient();
  const reveal = useRevealInExplorer();
  const showRevealError = useShowRevealError();

  return useMutation(() => ({
    mutationFn: async (id: string) => {
      let path: string;

      try {
        path = await queryClient.fetchQuery({
          ...instanceQueries.dir(id),
          staleTime: Infinity,
        });
      } catch (err) {
        showRevealError(err);

        throw err;
      }

      // Its own error is shown by `useRevealInExplorer`.
      await reveal.mutate({ path });
    },
  }));
};
