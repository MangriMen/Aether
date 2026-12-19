import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { splitProps } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { TransitionList } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { Account } from '../model/account';

import { AccountCard } from './AccountCard';

export type AccountsListProps = ComponentProps<'ul'> & {
  accounts: Account[];
  onActivate: (id: Account['id']) => void;
  onRemove: (id: Account['id']) => void;
};

export const AccountsList: Component<AccountsListProps> = (props) => {
  const [local, others] = splitProps(props, [
    'accounts',
    'onActivate',
    'onRemove',
    'class',
  ]);

  const [{ t }] = useTranslation();

  return (
    <ul
      class={cn('gap-2 relative flex flex-col overflow-x-hidden', local.class)}
      {...others}
    >
      <TransitionList
        each={local.accounts}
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
            username={account().username}
            active={account().active}
            accountType={account().accountType}
            onActivate={() => local.onActivate(account().id)}
            onRemove={() => local.onRemove(account().id)}
          />
        )}
      </TransitionList>
    </ul>
  );
};
