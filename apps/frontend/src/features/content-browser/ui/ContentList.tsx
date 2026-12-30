import type { ComponentProps } from '@solidjs/web';

import { For, type Component, Switch, Match, omit } from 'solid-js';

import type { ContentItem } from '@/features/content';

import { useSettingsSearchParams, SettingsTab } from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import { Button, EmptyState } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { CONTENT_GRID_CLASS } from '../model/contentCardLayout';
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
      class={cn('gap-3 flex grow flex-col overflow-y-auto', props.class)}
      {...others}
    >
      <Switch>
        <Match when={props.isLoading}>
          <div class={CONTENT_GRID_CLASS}>
            <ContentListSkeleton />
          </div>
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
          <EmptyState title={t('content.noProviders')}>
            <Button
              variant='secondary'
              onClick={() => settingsParams.open(SettingsTab.Plugins)}
            >
              {t('content.openPluginSettings')}
            </Button>
          </EmptyState>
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
          <EmptyState title={t('content.noResultsFound')} />
        </Match>

        <Match when={props.items}>
          {(items) => (
            <div class={CONTENT_GRID_CLASS}>
              <For each={items()}>
                {(item) => <ContentListItem item={item} />}
              </For>
            </div>
          )}
        </Match>
      </Switch>
    </div>
  );
};
