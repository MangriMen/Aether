import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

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
};

export const AccountsList: Component<AccountsListProps> = (props) => {
  const others = omit(props, 'accounts', 'onActivate', 'onRemove', 'class');

  const [{ t }] = useTranslation();

  const sortedAccounts = useSortedAccounts(() => props.accounts);

  return (
    <ul
      class={cn('gap-2 relative flex flex-col overflow-x-hidden', props.class)}
      {...others}
    >
      <TransitionList
        each={sortedAccounts()}
        getKey={(account) => account.id}
        name='animate-list-item'
        fallback={
          <span
            class={cn('h-12 inline-flex w-full items-center justify-center')}
          >
            {t('account.notFound')}
          </span>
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
