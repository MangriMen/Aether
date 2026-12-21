import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { QueryBoundary, Separator, SkeletonList } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { Account, AccountType } from '../model/account';

import { useAccounts } from '../api/accountQueries';
import { AccountLoginMethods } from './AccountLoginMethods';
import { AccountsList } from './AccountsList';

export type AccountsMenuProps = ComponentProps<'div'> & {
  onActivate: (id: Account['id']) => void;
  onCreate: (type: AccountType) => void;
  onLogout: (id: Account['id']) => void;
};

/** The accounts menu: loads the accounts itself; only the list waits on them. */
export const AccountsMenu: Component<AccountsMenuProps> = (props) => {
  const others = omit(props, 'onActivate', 'onCreate', 'onLogout', 'class');

  const [{ t }] = useTranslation();

  const accounts = useAccounts();

  return (
    <div class={cn('w-56', props.class)} {...others}>
      <QueryBoundary
        query={accounts}
        fallback={
          <div class='gap-2 p-3 flex flex-col'>
            <SkeletonList itemsCount={2} class='h-12 rounded-md' />
          </div>
        }
        errorClass='p-3'
        errorMessage={t('account.loadFailed')}
        retryLabel={t('common.retry')}
      >
        <AccountsList
          class='max-h-48 p-3 overflow-y-auto'
          accounts={accounts.data!}
          onActivate={props.onActivate}
          onRemove={props.onLogout}
        />
      </QueryBoundary>
      <Separator class='mb-3' />
      <AccountLoginMethods class='px-3 pb-3' onLogin={props.onCreate} />
    </div>
  );
};
