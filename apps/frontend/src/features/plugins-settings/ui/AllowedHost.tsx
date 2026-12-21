import type { ComponentProps } from '@solidjs/web';

import { Show, type Component, omit } from 'solid-js';

import { useIsWideAllowedHost } from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';
import { loadedData } from '@/shared/query';
import { cn } from '@/shared/utils';

import type { AllowedItemProps } from '../model/allowedItem';

import { AllowedItemLeadingItems } from './AllowedItemLeadingItems';
import { AllowedTruncatedText } from './AllowedTruncatedText';

export type AllowedHostProps = ComponentProps<'div'> &
  AllowedItemProps<string, string>;

export const AllowedHost: Component<AllowedHostProps> = (props) => {
  const others = omit(props, 'value', 'error', 'leadingItems', 'class');
  const [{ t }] = useTranslation();
  const isWide = useIsWideAllowedHost(() => props.value ?? '');

  return (
    <div class={cn('flex flex-col', props.class)} {...others}>
      <div
        class='
          group gap-2 rounded-sm px-2 py-1
          hover:bg-secondary/hover
          flex items-center justify-between select-none
        '
      >
        <AllowedTruncatedText value={props.value} />
        <AllowedItemLeadingItems items={props.leadingItems} />
      </div>
      <span class='text-destructive'>
        {props.error ? t('validation.hostRequired') : undefined}
      </span>
      <Show when={loadedData(isWide)}>
        <span class='px-2 text-sm text-warning'>
          {t('plugin.allowedHostsWide')}
        </span>
      </Show>
    </div>
  );
};
