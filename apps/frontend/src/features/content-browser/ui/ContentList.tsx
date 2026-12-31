import type { ComponentProps, JSX } from '@solidjs/web';

import { For, Show, type Component, Switch, Match, omit } from 'solid-js';

import type { ContentItem } from '@/features/content';

import { useSettingsSearchParams, SettingsTab } from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import { Button, EmptyState, LoadError } from '@/shared/ui-kit';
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
  onRetry?: () => void;
  /** Set where a query or a filter narrows the list: offered when nothing is found. */
  onReset?: () => void;
  /** Above and under what the list shows, scrolled with it. */
  header?: JSX.Element;
  footer?: JSX.Element;
};

export const ContentList: Component<ContentListProps> = (props) => {
  const others = omit(
    props,
    'items',
    'isLoading',
    'isError',
    'isProvidersError',
    'hasNoProviders',
    'onRetry',
    'onReset',
    'header',
    'footer',
    'class',
  );

  const [{ t }] = useTranslation();
  const settingsParams = useSettingsSearchParams();

  return (
    <div
      // `relative`: what is placed absolutely inside, such as text for screen readers, scrolls
      // with the list and does not stretch the page.
      class={cn(
        'page-end gap-3 relative flex grow flex-col overflow-y-auto',
        props.class,
      )}
      {...others}
    >
      {props.header}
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
          <LoadError
            class='m-auto'
            message={t('content.catalogLoadFailed')}
            onRetry={() => props.onRetry?.()}
          />
        </Match>

        <Match when={!props.items || props.items.length === 0}>
          <EmptyState title={t('content.noResultsFound')}>
            <Show when={props.onReset}>
              <Button variant='secondary' onClick={() => props.onReset?.()}>
                {t('content.resetSearch')}
              </Button>
            </Show>
          </EmptyState>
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
      {props.footer}
    </div>
  );
};
