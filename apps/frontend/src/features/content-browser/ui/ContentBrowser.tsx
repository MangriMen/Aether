import type { ComponentProps } from '@solidjs/web';

import {
  createMemo,
  createSignal,
  onSettled,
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
import { cn, debounce } from '@/shared/utils';

import { useContentBrowserFilters } from '../lib/useContentBrowserFilters';
import { SEARCH_QUERY_DEBOUNCE_DELAY } from '../model/contentBrowserConstants';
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

  // Follows the query from the URL; typing overrides it until the URL query changes.
  const [localQuery, setLocalQuery] = createSignal(() => state.query());

  // Typed and not yet written to the URL.
  let pendingQuery: string | undefined;

  const debounceSetQuery = debounce((query: string) => {
    pendingQuery = undefined;
    actions.setQuery(query);
  }, SEARCH_QUERY_DEBOUNCE_DELAY);

  const handleSearch = (query: string) => {
    pendingQuery = query;
    setLocalQuery(query);
    debounceSetQuery(query);
  };

  const takePendingQuery = () => {
    const query = pendingQuery;

    pendingQuery = undefined;
    debounceSetQuery.clear();

    return query;
  };

  // Back and forward land on an entry with its own query, which a late write would change.
  const handleHistoryMove = () => {
    takePendingQuery();
    // From the address: the router's state has not caught up yet.
    setLocalQuery(
      new URLSearchParams(window.location.search).get('query') ?? '',
    );
  };

  onSettled(() => {
    window.addEventListener('popstate', handleHistoryMove);

    return () => window.removeEventListener('popstate', handleHistoryMove);
  });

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

  // The last known count: without it the pagination would turn into a skeleton on every page.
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
            onChange={(type) =>
              actions.setContentType(type, takePendingQuery())
            }
            disabled={props.isLoading}
            isLoading={types().length === 0 || props.isLoading}
          />
          <ContentProviderSelect
            options={props.providers}
            value={state.provider()}
            onChange={(provider: Option<ContentProviderEntry> | null) =>
              actions.setProvider(provider, takePendingQuery())
            }
            isLoading={props.isLoading}
          />
        </div>

        <ContentSearchCard
          page={state.page()}
          pageSize={state.pageSize()}
          pageCount={pageCount()}
          contentType={state.contentType()}
          searchQuery={localQuery()}
          isLoading={content.isLoading() || props.isLoading}
          onSearch={handleSearch}
          onPageChange={(page) => actions.setPage(page, takePendingQuery())}
          onPageSizeChange={(size) =>
            actions.setPageSize(size, takePendingQuery())
          }
        />
      </div>

      <ContentList
        isLoading={content.isLoading() || props.isLoading}
        isError={content.isFailed()}
        isProvidersError={props.isProvidersError}
        hasNoProviders={props.providers.length === 0}
        items={content.data()?.items}
      />
    </div>
  );
};
