import type { ComponentProps } from '@solidjs/web';

import {
  createMemo,
  createSignal,
  merge,
  type Component,
  omit,
} from 'solid-js';

import type { ContentSearchParams, ContentType } from '@/features/content';
import type { Option } from '@/shared/ui-kit';

import {
  CONTENT_TYPES,
  contentSearchParamsToContentSearchParamsDto,
  useSearchContent,
} from '@/features/content';
import { isModLoader } from '@/features/minecraft';
import { isQueryFetching, loadedData } from '@/shared/query';
import { cn, debounce } from '@/shared/utils';

import type { ContentProviderEntry } from '../model/contentProviderMapper';

import { useContentBrowserFilters } from '../lib/useContentBrowserFilters';
import { SEARCH_QUERY_DEBOUNCE_DELAY } from '../model/contentBrowserConstants';
import { ContentList } from './ContentList';
import { ContentProviderSelect } from './ContentProviderSelect';
import { ContentSearchCard } from './ContentSearchCard';
import { ContentTypeTabs } from './ContentTypeTabs';

export type ContentBrowserProps = ComponentProps<'div'> & {
  providers: Option<ContentProviderEntry>[];
  isProvidersLoading?: boolean;
  isProvidersError?: boolean;
  types?: readonly ContentType[];
};

export const ContentBrowser: Component<ContentBrowserProps> = (props) => {
  const merged = merge({ types: CONTENT_TYPES }, props);

  const others = omit(
    merged,
    'providers',
    'isProvidersLoading',
    'isProvidersError',
    'types',
    'class',
  );

  const { state, actions } = useContentBrowserFilters(
    () => merged.providers,
    () => merged.types,
  );

  // Follows the query from the URL; typing overrides it until the URL query changes.
  const [localQuery, setLocalQuery] = createSignal(() => state.query());

  const debounceSetQuery = debounce(
    (query: string) => actions.setQuery(query),
    SEARCH_QUERY_DEBOUNCE_DELAY,
  );

  const handleSearch = (query: string) => {
    setLocalQuery(query);
    debounceSetQuery(query);
  };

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
        providerId: {
          pluginId: currentProvider.pluginId,
          capabilityId: currentProvider.capability.id,
        },
        page: state.page(),
        pageSize: state.pageSize(),
        query: state.query(),
        gameVersions: state.gameVersions(),
        loader: isModLoader(loader) ? loader : undefined,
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

  return (
    <div
      class={cn('gap-3 p-0.5 flex grow flex-col overflow-hidden', merged.class)}
      {...others}
    >
      <div class='gap-2 flex flex-col'>
        <div class='gap-2 flex justify-between'>
          <ContentTypeTabs
            items={merged.types}
            value={state.contentType()}
            onChange={actions.setContentType}
            disabled={merged.isProvidersLoading}
            isLoading={merged.types.length === 0 || merged.isProvidersLoading}
          />
          <ContentProviderSelect
            options={merged.providers}
            value={state.provider()}
            onChange={actions.setProvider}
            isLoading={merged.isProvidersLoading}
          />
        </div>

        <ContentSearchCard
          page={state.page()}
          pageSize={state.pageSize()}
          pageCount={loadedData(content)?.pageCount}
          contentType={state.contentType()}
          searchQuery={localQuery()}
          isLoading={isQueryFetching(content) || merged.isProvidersLoading}
          onSearch={handleSearch}
          onPageChange={actions.setPage}
          onPageSizeChange={actions.setPageSize}
        />
      </div>

      <ContentList
        isLoading={isQueryFetching(content) || merged.isProvidersLoading}
        isError={content.isError}
        isProvidersError={
          merged.isProvidersError && merged.providers.length === 0
        }
        hasNoProviders={merged.providers.length === 0}
        items={loadedData(content)?.items}
      />
    </div>
  );
};
