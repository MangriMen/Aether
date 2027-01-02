import type { PolymorphicProps } from '@kobalte/core/polymorphic';

import { omit, Show } from 'solid-js';

import type { ButtonProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import { Button, CombinedTooltip } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { AccountType } from '../model/account';

import { AccountAvatar } from './AccountAvatar';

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
      // The row paints the hover, so that the name and the remove button share one fill.
      class={cn(
        'px-3 gap-3 min-w-0 h-full flex-1 justify-start enabled:hover:bg-transparent',
        props.class,
        { 'pointer-events-none': props.active },
      )}
      variant='ghost'
      aria-current={props.active ? 'true' : undefined}
      {...others}
    >
      {/* The chosen one, marked as in the lists of choices. Clear of the focus ring: the menu
          opens with the focus on this row. A system color stays in contrast themes. */}
      <Show when={props.active}>
        <span
          class='left-1 h-4 w-0.75 bg-indicator pointer-events-none absolute top-1/2 -translate-y-1/2 rounded-full forced-colors:bg-[Highlight]'
          aria-hidden='true'
        />
      </Show>
      <AccountAvatar />
      <span class='min-w-0 flex flex-1 flex-col items-start'>
        {/* A name is whatever was stored: it stays in its line, and keeps its direction to itself. */}
        <bdi class='max-w-full truncate'>{props.username}</bdi>
        <span class='text-xs text-muted-foreground capitalize'>
          {t(`account.${props.accountType}`)}
        </span>
      </span>
    </CombinedTooltip>
  );
};
