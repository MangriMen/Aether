import type { ComponentProps } from '@solidjs/web';

import { For, type Component, Switch, Match, omit } from 'solid-js';

import type { ContentItem } from '@/features/content';

import { useSettingsSearchParams, SettingsTab } from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { ContentListItem } from './ContentListItem';
import { ContentListSkeleton } from './ContentListSkeleton';

export type ContentListProps = ComponentProps<'div'> & {
  items?: ContentItem[];
  isLoading?: boolean;
  isError?: boolean;
  isProvidersError?: boolean;
  hasNoProviders?: boolean;
};

export const ContentList: Component<ContentListProps> = (props) => {
  const others = omit(
    props,
    'items',
    'isLoading',
    'isError',
    'isProvidersError',
    'hasNoProviders',
    'class',
  );

  const [{ t }] = useTranslation();
  const settingsParams = useSettingsSearchParams();

  return (
    <div
      class={cn('gap-3 flex flex-col overflow-y-auto', props.class)}
      {...others}
    >
      <Switch>
        <Match when={props.isLoading}>
          <ContentListSkeleton />
        </Match>

        <Match when={props.isProvidersError}>
          <span
            class='
              text-xl font-medium text-muted-foreground flex grow items-center
              justify-center
            '
          >
            {t('content.providersError')}
          </span>
        </Match>

        <Match when={props.hasNoProviders}>
          <div class='gap-3 flex grow flex-col items-center justify-center'>
            <span class='text-lg text-muted-foreground'>
              {t('content.noProviders')}
            </span>
            <Button
              variant='secondary'
              onClick={() => settingsParams.open(SettingsTab.Plugins)}
            >
              {t('content.openPluginSettings')}
            </Button>
          </div>
        </Match>

        <Match when={props.isError}>
          <span
            class='
              text-xl font-medium text-muted-foreground flex grow items-center
              justify-center
            '
          >
            {t('content.providerErrorOrNotFound')}
          </span>
        </Match>

        <Match when={!props.items || props.items.length === 0}>
          <span
            class='
              text-lg text-muted-foreground flex grow items-center
              justify-center italic
            '
          >
            {t('content.noResultsFound')}
          </span>
        </Match>

        <Match when={props.items}>
          {(items) => (
            <For each={items()}>
              {(item) => <ContentListItem item={item} />}
            </For>
          )}
        </Match>
      </Switch>
    </div>
  );
};
