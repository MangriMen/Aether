import type { ComponentProps } from '@solidjs/web';

import {
  createMemo,
  createSignal,
  createUniqueId,
  Show,
  type Component,
  omit,
} from 'solid-js';

import type { ContentType } from '@/features/content';
import type { Option } from '@/shared/ui-kit';

import { CONTENT_TYPES } from '@/features/content';
import {
  ContentFilterPanel,
  ContentFiltersButton,
  ContentPickedFilters,
  ContentSortSelect,
  countPicked,
  resetFilters,
  setGroupLock,
  toggleFilter,
  useFilterGroups,
  useFilterPanel,
  type FilterGroup,
} from '@/features/content-filters';
import { formatNumber } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

import { useCatalogSearch } from '../lib/useCatalogSearch';
import { useContentBrowserFilters } from '../lib/useContentBrowserFilters';
import {
  type ContentProviderEntry,
  toProviderId,
} from '../model/contentProviderMapper';
import { ContentList } from './ContentList';
import { ContentPager } from './ContentPager';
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

  const [{ t, locale }] = useTranslation();

  const { state, actions } = useContentBrowserFilters(
    () => props.providers,
    types,
  );

  const source = createMemo(() => {
    const provider = state.provider()?.value;
    const contentType = state.contentType();

    // Nothing is asked while the instance is not there, nor of a type it does not take: the
    // tabs are about to move on.
    return provider &&
      !props.isLoading &&
      contentType &&
      types().includes(contentType)
      ? { providerId: toProviderId(provider), contentType }
      : undefined;
  });

  const { capabilities, applied, content, pageCount } = useCatalogSearch({
    source,
    filters: state.filters,
    lock: state.lock,
    pageSize: state.pageSize,
    query: state.query,
    update: actions.update,
  });

  const found = createMemo(() => {
    const total = content.data()?.totalCount;

    return typeof total === 'number'
      ? t('content.filters.found', {
          count: formatNumber(total, locale()),
        })
      : undefined;
  });

  const groups = useFilterGroups(capabilities.data, applied, state.lock);
  const selectedCount = () => countPicked(applied(), state.lock());

  const toggle = (group: FilterGroup, value: string) => {
    actions.update(toggleFilter(applied(), group.ref, value, group.isSingle));
  };

  const [root, setRoot] = createSignal<HTMLElement>();
  const panel = useFilterPanel(root);
  const panelId = createUniqueId();

  const hasProviders = () => props.isLoading || props.providers.length > 0;
  const isPanelShown = () => hasProviders() && panel.isOpen();
  // The order in use is among them even if the answer does not list it, so it can be changed.
  const sorts = () => [
    ...new Set([
      ...(capabilities.data()?.sorts ?? ['relevance' as const]),
      applied().sort ?? 'relevance',
    ]),
  ];

  let list: HTMLDivElement | undefined;
  let searchInput: HTMLInputElement | undefined;

  const isNarrowed = () => selectedCount() > 0 || state.query() !== '';

  const resetSearch = () => {
    actions.clearSearch(resetFilters(state.lock()));
    // The pressed button goes with the empty list.
    searchInput?.focus();
  };

  // The pages may stand under the list: a new one is read from its start.
  const setPage = (page: number) => {
    actions.setPage(page);

    if (list) {
      list.scrollTop = 0;
    }
  };

  const pager = () => (
    <ContentPager
      page={state.page()}
      pageSize={state.pageSize()}
      pageCount={pageCount()}
      isLoading={content.isLoading() || props.isLoading}
      onPageChange={setPage}
      onPageSizeChange={actions.setPageSize}
    />
  );

  return (
    <div
      ref={setRoot}
      class={cn('gap-3 flex grow flex-col overflow-hidden', props.class)}
      {...others}
    >
      <div class='gap-2 flex flex-col'>
        {/* With a wider font the tabs and the provider do not fit in one row of a small window. */}
        <div class='gap-2 flex flex-wrap justify-between'>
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
          contentType={state.contentType()}
          searchQuery={state.typedQuery()}
          onSearch={actions.search}
          inputRef={(element) => {
            searchInput = element;
          }}
        >
          <Show when={sorts().length > 1}>
            <ContentSortSelect
              options={sorts()}
              value={applied().sort ?? 'relevance'}
              // Relevance is the search without a choice.
              onChange={(sort) =>
                actions.update({
                  sort: sort === 'relevance' ? undefined : sort,
                })
              }
            />
          </Show>
          {/* A narrow page has no room for them here: they stand under the list. */}
          <Show when={panel.isDocked()}>{pager()}</Show>
          <Show when={hasProviders()}>
            <ContentFiltersButton
              ref={panel.setButton}
              panelId={panelId}
              isOpen={panel.isOpen()}
              selectedCount={selectedCount()}
              onClick={panel.toggle}
            />
          </Show>
        </ContentSearchCard>
      </div>

      <span role='status' class='sr-only'>
        {found()}
      </span>

      <div class='gap-3 relative flex min-h-0 grow'>
        <Show when={isPanelShown()}>
          <ContentFilterPanel
            id={panelId}
            ref={panel.setPanel}
            isOver={!panel.isDocked()}
            found={found()}
            selectedCount={selectedCount()}
            groups={groups()}
            isLoading={!capabilities.data() && !capabilities.isFailed()}
            isFailed={capabilities.isFailed()}
            isPartial={capabilities.data()?.categoriesUnavailable ?? false}
            isRetrying={capabilities.isFetching()}
            onToggle={toggle}
            onLockChange={(group, isLocked) =>
              actions.update(setGroupLock(group.ref, isLocked, state.lock()), {
                keepsPage: !isLocked,
              })
            }
            onReset={() => actions.update(resetFilters(state.lock()))}
            onRetry={capabilities.refetch}
            onClose={panel.close}
          />
        </Show>

        <ContentList
          ref={(element: HTMLDivElement) => {
            list = element;
          }}
          class='min-w-0 isolate'
          header={
            <Show when={hasProviders()}>
              <ContentPickedFilters groups={groups()} onToggle={toggle} />
            </Show>
          }
          footer={<Show when={!panel.isDocked()}>{pager()}</Show>}
          isLoading={content.isLoading() || props.isLoading}
          isError={content.isFailed()}
          isProvidersError={props.isProvidersError}
          hasNoProviders={props.providers.length === 0}
          items={content.data()?.items}
          onRetry={content.refetch}
          onReset={isNarrowed() ? resetSearch : undefined}
        />
      </div>
    </div>
  );
};
