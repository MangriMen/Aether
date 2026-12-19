import type { ComponentProps } from '@solidjs/web';

import {
  createEffect,
  createMemo,
  createSignal,
  mergeProps,
  splitProps,
  type Component,
} from 'solid-js';

import type { ContentSearchParams, ContentType } from '@/features/content';
import type { Option } from '@/shared/ui-kit';

import {
  CONTENT_TYPES,
  contentSearchParamsToContentSearchParamsDto,
  useSearchContent,
} from '@/features/content';
import { isModLoader } from '@/features/minecraft';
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
  const merged = mergeProps({ types: CONTENT_TYPES }, props);

  const [local, others] = splitProps(merged, [
    'providers',
    'isProvidersLoading',
    'isProvidersError',
    'types',
    'class',
  ]);

  const { state, actions } = useContentBrowserFilters(
    () => local.providers,
    () => local.types,
  );

  const [localQuery, setLocalQuery] = createSignal('');
  createEffect(() => setLocalQuery(state.query()));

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
      class={cn('gap-3 p-0.5 flex grow flex-col overflow-hidden', local.class)}
      {...others}
    >
      <div class='gap-2 flex flex-col'>
        <div class='gap-2 flex justify-between'>
          <ContentTypeTabs
            items={local.types}
            value={state.contentType()}
            onChange={actions.setContentType}
            disabled={local.isProvidersLoading}
            isLoading={local.types.length === 0 || local.isProvidersLoading}
          />
          <ContentProviderSelect
            options={local.providers}
            value={state.provider()}
            onChange={actions.setProvider}
            isLoading={local.isProvidersLoading}
          />
        </div>

        <ContentSearchCard
          page={state.page()}
          pageSize={state.pageSize()}
          pageCount={content.data?.pageCount}
          contentType={state.contentType()}
          searchQuery={localQuery()}
          isLoading={content.isFetching || local.isProvidersLoading}
          onSearch={handleSearch}
          onPageChange={actions.setPage}
          onPageSizeChange={actions.setPageSize}
        />
      </div>

      <ContentList
        isLoading={content.isFetching || local.isProvidersLoading}
        isError={content.isError}
        isProvidersError={
          local.isProvidersError && local.providers.length === 0
        }
        hasNoProviders={local.providers.length === 0}
        items={content.data?.items}
      />
    </div>
  );
};
