import type { Component } from 'solid-js';

import IconMdiAccount from '~icons/mdi/account';
import { Errored, Loading, omit } from 'solid-js';

import type { CombinedTooltipProps, IconButtonProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import {
  CombinedTooltip,
  IconButton,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useAccounts } from '../api/accountQueries';
import { useAccountMenu } from '../lib/useAccountMenu';
import { accountRequest } from '../model/accountRequest';
import { AccountsMenu } from './AccountsMenu';

export type AccountSelectButtonProps = IconButtonProps & {
  /** Writes the name of the active account beside the icon. */
  showName?: boolean;
};

/** Reads the accounts: it suspends, and the label stands in until then. */
const ActiveAccountName: Component<{ fallback: string | undefined }> = (
  props,
) => {
  const accounts = useAccounts();

  return (
    <>
      {accounts.data?.find((account) => account.active)?.username ??
        props.fallback}
    </>
  );
};

/** Its own boundaries: a list that waits or fails leaves the button with its label. */
const ActiveAccountLabel: Component<{ fallback: string | undefined }> = (
  props,
) => (
  <Errored fallback={props.fallback}>
    <Loading fallback={props.fallback}>
      <ActiveAccountName fallback={props.fallback} />
    </Loading>
  </Errored>
);

export const AccountSelectButton: Component<AccountSelectButtonProps> = (
  props,
) => {
  const [{ t }] = useTranslation();
  const others = omit(props, 'showName');
  const label = () => t('common.account');

  const menu = useAccountMenu();

  return (
    <Popover
      placement='right-end'
      open={menu.isOpen()}
      onOpenChange={menu.onOpenChange}
    >
      <PopoverTrigger
        as={(triggerProps: CombinedTooltipProps) => (
          <CombinedTooltip
            // Collapsed, the icon alone does not tell who is chosen.
            label={
              <bdi class='wrap-anywhere'>
                <ActiveAccountLabel fallback={label()} />
              </bdi>
            }
            placement='right'
            disableTooltip={props.showName}
            as={IconButton}
            variant='ghost'
            size='lg'
            // With the name written, the button is called by it. The tooltip is no string,
            // so the menu and the collapsed icon are named here.
            aria-label={props.showName ? undefined : label()}
            {...others}
            {...triggerProps}
          >
            <IconMdiAccount />
            {/* Stays until its transition ends, as the sidebar narrows. */}
            <span
              class={cn(
                'min-w-0 duration-small truncate text-sm transition-[visibility]',
                { invisible: !props.showName },
              )}
            >
              <ActiveAccountLabel fallback={label()} />
            </span>
          </CombinedTooltip>
        )}
      />
      <PopoverContent
        class='p-0 flex max-h-[calc(100dvh-4rem)] w-max flex-col'
        onInteractOutside={menu.onInteractOutside}
        onCloseAutoFocus={menu.onCloseAutoFocus}
      >
        <AccountsMenu
          instanceName={accountRequest()?.instanceName}
          onCreate={menu.create}
          onActivate={menu.activate}
          onLogout={menu.remove}
        />
      </PopoverContent>
    </Popover>
  );
};
