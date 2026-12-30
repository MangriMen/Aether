import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit, Show } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { TransitionList } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { Account } from '../model/account';

import { useSortedAccounts } from '../lib/useSortedAccounts';
import { AccountCard } from './AccountCard';

export type AccountsListProps = ComponentProps<'ul'> & {
  accounts: Account[];
  onActivate: (id: Account['id']) => void;
  onRemove: (id: Account['id']) => void;
  /** The menu says something else about the lack of accounts. */
  hideEmptyText?: boolean;
};

export const AccountsList: Component<AccountsListProps> = (props) => {
  const others = omit(
    props,
    'accounts',
    'onActivate',
    'onRemove',
    'hideEmptyText',
    'class',
  );

  const [{ t }] = useTranslation();

  const sortedAccounts = useSortedAccounts(() => props.accounts);

  return (
    <ul
      class={cn('gap-1 relative flex flex-col overflow-x-hidden', props.class)}
      {...others}
    >
      <TransitionList
        each={sortedAccounts()}
        getKey={(account) => account.id}
        name='animate-list-item'
        fallback={
          <Show when={!props.hideEmptyText}>
            <li class='px-1 text-sm text-muted-foreground'>
              {t('account.notFound')}
            </li>
          </Show>
        }
      >
        {(account) => (
          <AccountCard
            class='animate-list-item'
            as='li'
            aria-label={account().username}
            username={account().username}
            active={account().active}
            accountType={account().accountType}
            onActivate={() => props.onActivate(account().id)}
            onRemove={() => props.onRemove(account().id)}
          />
        )}
      </TransitionList>
    </ul>
  );
};
