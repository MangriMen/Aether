import type { ComponentProps } from '@solidjs/web';

import {
  type RouteSectionProps,
  useMatch,
  useNavigate,
  useParams,
} from '@solidjs/router';
import { Dynamic } from '@solidjs/web';
import { For, Show, type Component, omit } from 'solid-js';

import {
  CONTENT_ROUTES,
  createContentPageHref,
  createContentVersionsHref,
  useContent,
  useContentContext,
} from '@/features/content';
import { useTranslation } from '@/shared/i18n';
import { isQueryLoading, loadedData } from '@/shared/query';
import {
  LoadError,
  Separator,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import {
  CONTENT_ITEM_PAGE_TABS_DEFINITION,
  ContentItemPageTab,
} from '../model/contentItemPageTabs';
import { ContentItemPageInfo } from './ContentItemPageInfo';

export type ContentItemPageProps = ComponentProps<'div'> &
  Partial<RouteSectionProps>;

export const ContentItemPage: Component<ContentItemPageProps> = (props) => {
  const others = omit(props, 'class', 'params', 'location', 'data', 'children');

  const [{ t }] = useTranslation();

  const [context] = useContentContext();

  const params = useParams();
  const navigate = useNavigate();

  const versionsMatch = useMatch(
    () => `${CONTENT_ROUTES.CONTENT_ITEM_VERSIONS(params.contentId ?? '')}/*`,
  );

  // The address picks the tab, so a link can land on a version and Back works.
  const activeTab = (): ContentItemPageTab =>
    versionsMatch()
      ? ContentItemPageTab.Versions
      : ContentItemPageTab.Description;

  const handleTabChange = (value: string) => {
    if (value === activeTab()) {
      return;
    }

    const hrefParams = {
      instanceId: context.instanceId,
      providerId: context.providerId,
    };
    const contentId = params.contentId ?? '';

    navigate(
      value === ContentItemPageTab.Versions
        ? createContentVersionsHref(contentId, hrefParams)
        : createContentPageHref(contentId, hrefParams),
      { replace: true },
    );
  };

  const item = useContent(() =>
    params.contentId && context.providerId
      ? {
          contentId: params.contentId,
          providerId: context.providerId,
        }
      : undefined,
  );

  // A failed background refresh keeps the item that is already shown.
  const hasLoadError = () => item.isError && !loadedData(item);

  return (
    <div
      class={cn('gap-4 p-0.5 flex grow flex-col overflow-hidden', props.class)}
      {...others}
    >
      <Show
        when={!hasLoadError()}
        fallback={
          <div class='flex grow items-center justify-center'>
            <LoadError
              message={t('common.loadFailed')}
              retryLabel={t('common.retry')}
              onRetry={() => void item.refetch()}
            />
          </div>
        }
      >
        <ContentItemPageInfo
          item={loadedData(item)}
          isLoading={isQueryLoading(item)}
        />
        <Separator />

        <Tabs
          class='p-0.5 flex flex-col overflow-hidden'
          value={activeTab()}
          onChange={handleTabChange}
        >
          <TabsList class='p-0 self-start'>
            <For each={CONTENT_ITEM_PAGE_TABS_DEFINITION}>
              {(tab) => (
                <TabsTrigger value={tab.value}>
                  {t(`content.item.${tab.label}`)}
                </TabsTrigger>
              )}
            </For>
          </TabsList>

          <For each={CONTENT_ITEM_PAGE_TABS_DEFINITION}>
            {(tab) => (
              <TabsContent
                class='flex flex-1 flex-col overflow-hidden'
                value={tab.value}
              >
                <Dynamic
                  class='flex flex-1 flex-col overflow-hidden'
                  component={tab.component}
                  item={loadedData(item)}
                />
              </TabsContent>
            )}
          </For>
        </Tabs>
      </Show>
    </div>
  );
};
