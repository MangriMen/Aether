import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit, Show } from 'solid-js';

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
  /** The instance whose launch waits for an account. */
  instanceName?: string;
};

/** The accounts menu: loads the accounts itself; only the list waits on them. */
export const AccountsMenu: Component<AccountsMenuProps> = (props) => {
  const others = omit(
    props,
    'onActivate',
    'onCreate',
    'onLogout',
    'instanceName',
    'class',
  );

  const [{ t }] = useTranslation();

  const accounts = useAccounts();

  return (
    <div class={cn('w-72 min-h-0 flex flex-col', props.class)} {...others}>
      <h2 class='px-3 pt-3 pb-2 font-medium shrink-0'>
        {t('account.menuTitle')}
      </h2>
      <Show when={props.instanceName}>
        {(name) => (
          <p class='px-3 pb-2 text-sm line-clamp-4 shrink-0 wrap-anywhere'>
            {t('account.neededToLaunch', { name: name() })}
          </p>
        )}
      </Show>
      <QueryBoundary
        query={accounts}
        fallback={
          <div class='gap-1 px-2 pb-2 flex flex-col'>
            <SkeletonList itemsCount={2} class='h-12 rounded-md' />
          </div>
        }
        errorClass='px-3 pb-3'
        errorMessage={t('account.loadFailed')}
      >
        <AccountsList
          class='max-h-64 min-h-0 px-2 pb-2 overflow-y-auto'
          accounts={accounts.data!}
          onActivate={props.onActivate}
          onRemove={props.onLogout}
          hideEmptyText={props.instanceName !== undefined}
        />
      </QueryBoundary>
      <Separator class='shrink-0' />
      <AccountLoginMethods class='p-2 shrink-0' onLogin={props.onCreate} />
    </div>
  );
};
