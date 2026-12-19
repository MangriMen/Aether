import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';

import { Polymorphic } from '@kobalte/core/polymorphic';
import IconMdiDelete from '~icons/mdi/delete';
import { splitProps } from 'solid-js';

import type { ButtonProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip, IconButton } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { AccountType } from '../model/account';

import { AccountButton } from './AccountButton';

export type AccountCardProps = { class?: string } & {
  username: string;
  active: boolean;
  accountType: AccountType;
  accountButtonProps?: ButtonProps;
  removeButtonProps?: ButtonProps;
  onActivate?: () => void;
  onRemove?: () => void;
};

export const AccountCard = <T extends ValidComponent = 'div'>(
  props: PolymorphicProps<T, AccountCardProps>,
) => {
  const [local, others] = splitProps(props, [
    'username',
    'active',
    'accountType',
    'onActivate',
    'onRemove',
    'accountButtonProps',
    'removeButtonProps',
    'class',
  ]);

  const [{ t }] = useTranslation();

  return (
    <Polymorphic
      class={cn('h-12 rounded-md flex justify-between border', local.class)}
      {...others}
    >
      <AccountButton
        username={local.username}
        active={local.active}
        accountType={local.accountType}
        onClick={local.onActivate}
        {...local.accountButtonProps}
      />

      <div class='flex items-start justify-start'>
        <CombinedTooltip
          label={t('account.removeAccount')}
          as={IconButton}
          class='
            p-0
            hover:bg-destructive!
            aspect-square size-full rounded-l-none
            focus:z-10
          '
          variant='ghost'
          icon={IconMdiDelete}
          onClick={local.onRemove}
          {...local.removeButtonProps}
        />
      </div>
    </Polymorphic>
  );
};
