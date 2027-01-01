import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import IconMdiLoginVariant from '~icons/mdi/login-variant';
import IconMdiPlus from '~icons/mdi/plus';
import { omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button, CombinedTooltip } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { AccountType } from '../model/account';

export type AccountLoginMethodsProps = ComponentProps<'div'> & {
  onLogin: (type: AccountType) => void;
};

export const AccountLoginMethods: Component<AccountLoginMethodsProps> = (
  props,
) => {
  const others = omit(props, 'onLogin', 'class');

  const [{ t }] = useTranslation();

  const onMicrosoft = () => {
    props.onLogin('microsoft');
  };

  const onOffline = () => {
    props.onLogin('offline');
  };

  return (
    <div class={cn('gap-1 flex flex-col', props.class)} {...others}>
      <CombinedTooltip
        label={t('account.signInMinecraft')}
        placement='right'
        gutter={12}
        as={Button}
        variant='ghost'
        class='px-2 justify-start'
        onClick={onMicrosoft}
        // TODO: implement minecraft login
        disabled
      >
        <IconMdiLoginVariant aria-hidden='true' />
        {t('account.signIn')}
      </CombinedTooltip>
      <Button variant='ghost' class='px-2 justify-start' onClick={onOffline}>
        <IconMdiPlus aria-hidden='true' />
        {t('account.addOffline')}
      </Button>
    </div>
  );
};
