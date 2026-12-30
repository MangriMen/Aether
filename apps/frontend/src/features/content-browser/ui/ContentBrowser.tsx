import type { ComponentProps } from '@solidjs/web';

import { createMemo, type Component, omit } from 'solid-js';

import type { ContentSearchParams, ContentType } from '@/features/content';
import type { Option } from '@/shared/ui-kit';

import {
  CONTENT_TYPES,
  contentSearchParamsToContentSearchParamsDto,
  useSearchContent,
} from '@/features/content';
import { isModLoader } from '@/features/minecraft';
import { cn } from '@/shared/utils';

import { useContentBrowserFilters } from '../lib/useContentBrowserFilters';
import {
  type ContentProviderEntry,
  toProviderId,
} from '../model/contentProviderMapper';
import { ContentList } from './ContentList';
import { ContentProviderSelect } from './ContentProviderSelect';
import { ContentSearchCard } from './ContentSearchCard';
import { ContentTypeTabs } from './ContentTypeTabs';

export type ContentBrowserProps = ComponentProps<'div'> & {
  providers: Option<ContentProviderEntry>[];
  /** The providers, or the instance the content is for, are not there yet. */
  isLoading?: boolean;
  isProvidersError?: boolean;
  types?: readonly ContentType[];
};

export const ContentBrowser: Component<ContentBrowserProps> = (props) => {
  // Not a `merge` default: an explicit `undefined` (all types) would override it in Solid 2.
  const types = () => props.types ?? CONTENT_TYPES;

  const others = omit(
    props,
    'providers',
    'isLoading',
    'isProvidersError',
    'types',
    'class',
  );

  const { state, actions } = useContentBrowserFilters(
    () => props.providers,
    types,
  );

  const contentSearchParams = createMemo(
    (): ContentSearchParams | undefined => {
      const currentProvider = state.provider()?.value;

      if (!currentProvider) {
        return;
      }

      const contentType = state.contentType();

      if (!contentType) {
        return;
      }

      const loader = state.loader();

      return {
        contentType,
        providerId: toProviderId(currentProvider),
        page: state.page(),
        pageSize: state.pageSize(),
        query: state.query(),
        gameVersions: state.gameVersions(),
        loaders: isModLoader(loader) ? [loader] : undefined,
      };
    },
  );

  const content = useSearchContent(() => {
    const params = contentSearchParams();

    if (!params) {
      return params;
    }

    return contentSearchParamsToContentSearchParamsDto(params);
  });

  // The last known count: without it the pagination would turn into a skeleton on every page.
  const pageCount = createMemo<number | undefined>(
    (previous) => content.data()?.pageCount ?? previous,
  );

  return (
    <div
      class={cn('gap-3 flex grow flex-col overflow-hidden', props.class)}
      {...others}
    >
      <div class='gap-2 flex flex-col'>
        <div class='gap-2 flex justify-between'>
          <ContentTypeTabs
            items={types()}
            value={state.contentType()}
            onChange={actions.setContentType}
            disabled={props.isLoading}
            isLoading={types().length === 0 || props.isLoading}
          />
          <ContentProviderSelect
            options={props.providers}
            value={state.provider()}
            onChange={actions.setProvider}
            isLoading={props.isLoading}
          />
        </div>

        <ContentSearchCard
          page={state.page()}
          pageSize={state.pageSize()}
          pageCount={pageCount()}
          contentType={state.contentType()}
          searchQuery={state.typedQuery()}
          isLoading={content.isLoading() || props.isLoading}
          onSearch={actions.search}
          onPageChange={actions.setPage}
          onPageSizeChange={actions.setPageSize}
        />
      </div>

      <ContentList
        isLoading={content.isLoading() || props.isLoading}
        isError={content.isFailed()}
        isProvidersError={props.isProvidersError}
        hasNoProviders={props.providers.length === 0}
        items={content.data()?.items}
        onRetry={content.refetch}
      />
    </div>
  );
};
