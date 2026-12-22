import type { ComponentProps } from '@solidjs/web';

import { createMemo, createSignal, type Component, omit } from 'solid-js';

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
  // Not a `merge` default: an explicit `undefined` (all types) would override it in Solid 2.
  const types = () => props.types ?? CONTENT_TYPES;

  const others = omit(
    props,
    'providers',
    'isProvidersLoading',
    'isProvidersError',
    'types',
    'class',
  );

  const { state, actions } = useContentBrowserFilters(
    () => props.providers,
    types,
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

  // The last known count: without it the pagination would unmount on every page and lose focus.
  const pageCount = createMemo<number | undefined>(
    (previous) => content.data()?.pageCount ?? previous,
  );

  return (
    <div
      class={cn('gap-3 p-0.5 flex grow flex-col overflow-hidden', props.class)}
      {...others}
    >
      <div class='gap-2 flex flex-col'>
        <div class='gap-2 flex justify-between'>
          <ContentTypeTabs
            items={types()}
            value={state.contentType()}
            onChange={actions.setContentType}
            disabled={props.isProvidersLoading}
            isLoading={types().length === 0 || props.isProvidersLoading}
          />
          <ContentProviderSelect
            options={props.providers}
            value={state.provider()}
            onChange={actions.setProvider}
            isLoading={props.isProvidersLoading}
          />
        </div>

        <ContentSearchCard
          page={state.page()}
          pageSize={state.pageSize()}
          pageCount={pageCount()}
          contentType={state.contentType()}
          searchQuery={localQuery()}
          isLoading={content.isFetching() || props.isProvidersLoading}
          onSearch={handleSearch}
          onPageChange={actions.setPage}
          onPageSizeChange={actions.setPageSize}
        />
      </div>

      <ContentList
        isLoading={content.isFetching() || props.isProvidersLoading}
        isError={content.error() !== null}
        isProvidersError={
          props.isProvidersError && props.providers.length === 0
        }
        hasNoProviders={props.providers.length === 0}
        items={content.data()?.items}
      />
    </div>
  );
};
