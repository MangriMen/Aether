import type { PolymorphicProps } from '@kobalte/core/polymorphic';

import { omit } from 'solid-js';

import type { ButtonProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import { Button, CombinedTooltip } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { AccountType } from '../model/account';

export type AccountButtonProps = ButtonProps & {
  username: string;
  active: boolean;
  accountType: AccountType;
};

export const AccountButton = (
  props: PolymorphicProps<'button', AccountButtonProps>,
) => {
  const others = omit(props, 'username', 'accountType', 'active', 'class');

  const [{ t }] = useTranslation();

  return (
    <CombinedTooltip
      label={t('account.activate')}
      disableTooltip={props.active}
      as={Button}
      class={cn('px-2 size-full justify-start rounded-r-none', props.class, {
        'bg-secondary/secondary pointer-events-none': props.active,
      })}
      variant='ghost'
      aria-current={props.active ? 'true' : undefined}
      {...others}
    >
      <div class='flex flex-col items-start'>
        <span class='font-bold'>{props.username}</span>
        <span class='text-muted-foreground capitalize'>
          {t(`account.${props.accountType}`)}
        </span>
      </div>
    </CombinedTooltip>
  );
};
