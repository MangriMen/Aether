import { useMutation, useQueryClient } from '@tanstack/solid-query';

import { showError } from '@/features/errors';
import { instanceCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { invalidateAnew, useAnsweredQuery } from '@/shared/query';

import { instanceKeys } from './instanceQueryKeys';
import { useInstanceName } from './useInstanceName';

/** The id of the pinned instance: `null` for none, `undefined` until it is read. */
export const usePinnedInstanceId = () =>
  useAnsweredQuery(() => ({
    queryKey: instanceKeys.pinned(),
    queryFn: instanceCommands.getPinned,
    // The home page waits for it: kept while away, so that coming back does not.
    gcTime: Infinity,
  }));

/** Pins the instance instead of the one pinned before, or takes its pin off. */
export const useSetInstancePinned = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();
  const nameOf = useInstanceName();

  return useMutation(() => ({
    mutationFn: ({ id, isPinned }: { id: string; isPinned: boolean }) =>
      isPinned ? instanceCommands.pin(id) : instanceCommands.unpin(id),
    // Written to the cache at once: with no one reading it, as after a menu of the sidebar, the
    // home page would show the old pin until it had read anew.
    onSuccess: (_, { id, isPinned }) => {
      queryClient.setQueryData<string | null>(
        instanceKeys.pinned(),
        (current) => {
          if (isPinned) {
            return id;
          }

          return current === id ? null : current;
        },
      );
    },
    // After a failure too: the pin that was read may be stale.
    onSettled: () => {
      void invalidateAnew(queryClient, { queryKey: instanceKeys.pinned() });
    },
    onError: (err, { id, isPinned }) => {
      void nameOf(id).then((name) => {
        showError({
          title: isPinned
            ? t('instance.pinError', { name })
            : t('instance.unpinError', { name }),
          err,
          t,
        });
      });
    },
  }));
};
