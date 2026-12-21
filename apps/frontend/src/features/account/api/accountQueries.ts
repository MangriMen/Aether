import { useMutation, useQueryClient } from '@tanstack/solid-query';

import { showError, isLauncherError } from '@/features/errors';
import { authCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { useSuspendingQuery } from '@/shared/query';

import { isAuthValidationError } from '../model/accountError';
import { accountCache } from './accountCache';
import { accountKeys } from './accountQueryKeys';

const accountQueries = {
  list: () => ({
    queryKey: accountKeys.list(),
    queryFn: authCommands.listAccounts,
    reconcile: 'id',
    staleTime: Infinity,
    // Only the open accounts menu observes the list: keep it between openings.
    gcTime: Infinity,
  }),
} as const;

/** Suspends: read its data under a `QueryBoundary`. */
export const useAccounts = () => useSuspendingQuery(accountQueries.list);

export const useCreateOfflineAccount = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: authCommands.createOfflineAccount,
    onSuccess: () => accountCache.invalidate.list(queryClient),
    onError: (err) => {
      if (
        isLauncherError(err) &&
        err.type === 'auth' &&
        isAuthValidationError(err.payload)
      ) {
        return;
      }

      showError({
        title: t('account.createOfflineError'),
        err,
        t,
      });
    },
  }));
};

export const useChangeAccount = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: authCommands.changeAccount,
    onSuccess: () => accountCache.invalidate.list(queryClient),
    onError: (err) => {
      showError({
        title: t('account.changeError'),
        err,
        t,
      });
    },
  }));
};

export const useLogout = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: authCommands.logout,
    onSuccess: () => accountCache.invalidate.list(queryClient),
    onError: (err) => {
      showError({
        title: t('account.logoutError'),
        err,
        t,
      });
    },
  }));
};
