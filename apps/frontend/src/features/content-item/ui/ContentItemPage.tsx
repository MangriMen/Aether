import type { ComponentProps } from '@solidjs/web';

import {
  type RouteSectionProps,
  useMatch,
  useNavigate,
  useParams,
} from '@solidjs/router';
import { Dynamic } from '@solidjs/web';
import { For, Show, type Component, createMemo, omit } from 'solid-js';

import {
  CONTENT_ROUTE_PATTERNS,
  createContentPageHref,
  createContentVersionsHref,
  toSectionContentItem,
  useContent,
  useContentContext,
  useContentHrefParams,
  useListedContentIcon,
} from '@/features/content';
import { useTranslation } from '@/shared/i18n';
import {
  LoadError,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useOpenVersion } from '../lib/useOpenVersion';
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
  const hrefParams = useContentHrefParams();

  const params = useParams();
  const navigate = useNavigate();

  // A pattern, not this item's address: an encoded id would not match its own decoded form.
  const versionsMatch = useMatch(
    () => CONTENT_ROUTE_PATTERNS.CONTENT_ITEM_VERSIONS,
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

    const contentId = params.contentId ?? '';

    navigate(
      value === ContentItemPageTab.Versions
        ? createContentVersionsHref(contentId, hrefParams())
        : createContentPageHref(contentId, hrefParams()),
      { replace: true },
    );
  };

  const contentParams = () =>
    params.contentId && context.providerId
      ? {
          contentId: params.contentId,
          providerId: context.providerId,
        }
      : undefined;

  const content = useContent(contentParams);
  const listedIconUrl = useListedContentIcon(contentParams);

  const openVersion = useOpenVersion(() => params.versionId);

  // The screen of a version installs that version. One that shows none, failed
  // to load or not offered by the provider, leaves the buttons of the project.
  const hideActions = () =>
    Boolean(params.versionId) && !openVersion.isFailed();

  const sectionItem = createMemo(() => {
    const data = content.data();
    return (
      data &&
      toSectionContentItem(
        data,
        context.filters?.contentType,
        context.providerId,
      )
    );
  });

  return (
    <div
      class={cn(
        'gap-2 [@media(min-height:600px)]:gap-4 flex grow flex-col overflow-hidden',
        props.class,
      )}
      {...others}
    >
      <Show
        when={!content.isFailed()}
        fallback={
          <div class='mb-page flex grow items-center justify-center'>
            <LoadError onRetry={content.refetch} />
          </div>
        }
      >
        <ContentItemPageInfo
          item={sectionItem()}
          isLoading={content.isLoading()}
          hideActions={hideActions()}
          isCompact={activeTab() === ContentItemPageTab.Versions}
          contentId={params.contentId}
          listedIconUrl={listedIconUrl()}
        />

        <Tabs
          class='flex flex-col overflow-hidden'
          value={activeTab()}
          onChange={handleTabChange}
        >
          <TabsList class='self-start'>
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
                  item={sectionItem()}
                />
              </TabsContent>
            )}
          </For>
        </Tabs>
      </Show>
    </div>
  );
};
