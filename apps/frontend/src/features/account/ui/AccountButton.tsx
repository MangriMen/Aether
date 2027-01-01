import type { PolymorphicProps } from '@kobalte/core/polymorphic';

import IconMdiAccount from '~icons/mdi/account';
import IconMdiCheck from '~icons/mdi/check';
import { omit, Show } from 'solid-js';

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
      // Beside the menu, not over the neighbours; far enough to clear the remove button.
      placement='right'
      gutter={56}
      as={Button}
      class={cn(
        'px-2 gap-2 min-w-0 h-full flex-1 justify-start rounded-r-none',
        props.class,
        { 'bg-secondary/secondary pointer-events-none': props.active },
      )}
      variant='ghost'
      aria-current={props.active ? 'true' : undefined}
      {...others}
    >
      <IconMdiAccount class='text-xl shrink-0' aria-hidden='true' />
      <span class='min-w-0 flex flex-1 flex-col items-start'>
        {/* A name is whatever was stored: it stays in its line, and keeps its direction to itself. */}
        <bdi class='max-w-full truncate'>{props.username}</bdi>
        <span class='text-xs text-muted-foreground capitalize'>
          {t(`account.${props.accountType}`)}
        </span>
      </span>
      <Show when={props.active}>
        <IconMdiCheck class='shrink-0' aria-hidden='true' />
      </Show>
    </CombinedTooltip>
  );
};
