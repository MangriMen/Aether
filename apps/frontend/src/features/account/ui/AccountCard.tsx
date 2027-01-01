import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';

import { Polymorphic } from '@kobalte/core/polymorphic';
import IconMdiDelete from '~icons/mdi/delete';
import { omit } from 'solid-js';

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
  const others = omit(
    props,
    'username',
    'active',
    'accountType',
    'onActivate',
    'onRemove',
    'accountButtonProps',
    'removeButtonProps',
    'class',
  );

  const [{ t }] = useTranslation();

  return (
    <Polymorphic
      class={cn('h-12 rounded-md flex shrink-0 items-center', props.class)}
      {...others}
    >
      <AccountButton
        username={props.username}
        active={props.active}
        accountType={props.accountType}
        // The active button stays in the Tab order, so the keyboard can still press it.
        onClick={() => {
          if (!props.active) {
            props.onActivate?.();
          }
        }}
        {...props.accountButtonProps}
      />

      <CombinedTooltip
        label={t('account.removeAccount')}
        placement='right'
        gutter={12}
        as={IconButton}
        class='
          hover:bg-destructive!
          h-full shrink-0 rounded-l-none
        '
        variant='ghost'
        icon={IconMdiDelete}
        onClick={props.onRemove}
        {...props.removeButtonProps}
      />
    </Polymorphic>
  );
};
