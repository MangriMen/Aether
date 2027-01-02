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
      class={cn(
        // Not positioned: a leaving row of the list is made `absolute`, which this would undo.
        'h-12 rounded-md flex shrink-0 items-center',
        {
          'bg-secondary/secondary': props.active,
          'hover:bg-accent/hover focus-within:bg-accent/hover': !props.active,
        },
        props.class,
      )}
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
        // Quiet until it is pointed at.
        class='
          mr-1 size-8 text-muted-foreground
          enabled:hover:bg-destructive/hover
          enabled:hover:text-destructive-soft-foreground
          shrink-0
          [&_svg]:fill-current
        '
        variant='ghost'
        icon={IconMdiDelete}
        onClick={props.onRemove}
        {...props.removeButtonProps}
      />
    </Polymorphic>
  );
};
