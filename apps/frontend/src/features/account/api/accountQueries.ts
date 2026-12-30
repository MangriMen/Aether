import { useMutation, useQueryClient } from '@tanstack/solid-query';

import { showError } from '@/features/errors';
import { authCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { useQuery } from '@/shared/query';

import type { Account } from '../model/account';

import { isAuthValidationError } from '../model/accountError';
import { requestAccount, type AccountRequest } from '../model/accountRequest';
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
export const useAccounts = () => useQuery(accountQueries.list);

/**
 * Runs what needs an account, or asks for one first. No account is an empty list: with accounts
 * and none active, the backend picks one by itself.
 */
export const useRequireAccount = () => {
  const queryClient = useQueryClient();

  return async (request: AccountRequest) => {
    const cached = queryClient.getQueryState<Account[]>(accountKeys.list());

    // Right away while the cache knows of an account: the common press waits for nothing.
    if (cached?.data?.length && !cached.isInvalidated) {
      request.onAccount();
      return;
    }

    let accounts: Account[] | undefined;

    try {
      accounts = await queryClient.fetchQuery({
        ...accountQueries.list(),
        retry: false,
      });
    } catch {
      // A list that cannot be read stops nothing: the backend tells what is wrong.
    }

    // With nowhere to ask, the launch goes on and the backend tells why it cannot.
    if (accounts?.length !== 0 || !requestAccount(request)) {
      request.onAccount();
    }
  };
};

export const useCreateOfflineAccount = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: authCommands.createOfflineAccount,
    onSuccess: () => accountCache.invalidate.list(queryClient),
    onError: (err) => {
      if (isAuthValidationError(err)) {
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
        persistent: false,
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
