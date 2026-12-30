import { useQueryClient } from '@tanstack/solid-query';

import { askConfirmation } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';

import type { Account } from '../model/account';

import { useLogout } from '../api/accountQueries';
import { accountKeys } from '../api/accountQueryKeys';

/** Asks before an account is removed. */
export const useRemoveAccountWithConfirmation = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();
  const { mutate: logout } = useLogout();

  return async (id: Account['id']) => {
    // Read before asking: a refetch writes the list in place.
    const accounts =
      queryClient.getQueryData<Account[]>(accountKeys.list()) ?? [];
    const account = accounts.find((item) => item.id === id);

    if (!account) {
      return;
    }

    // What the removal leads to: with none left there is nothing to play with, and in place of
    // the current one the core makes another current.
    const note = () => {
      if (accounts.length === 1) {
        return ` ${t('account.removeLastNote')}`;
      }

      return account.active ? ` ${t('account.removeActiveNote')}` : '';
    };

    const confirmed = await askConfirmation({
      header: t('account.removeTitle', { name: account.username }),
      description: `${t('account.removeDescription')}${note()}`,
      allow: t('common.remove'),
      deny: t('common.cancel'),
      destructive: true,
    });

    if (confirmed) {
      void logout(id);
    }
  };
};
