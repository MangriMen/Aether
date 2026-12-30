import type { Accessor } from 'solid-js';

import {
  createEffect,
  createMemo,
  createSignal,
  onSettled,
  untrack,
} from 'solid-js';

import type {
  ContentFilters,
  ContentType,
  FiltersChangeOptions,
} from '@/features/content';
import type { Option } from '@/shared/ui-kit';

import {
  decodeContentSearchParams,
  isSameProvider,
  useContentContext,
} from '@/features/content';
import { isFiltersEqual } from '@/features/content-filters';
import { debounce } from '@/shared/utils';

import type { ContentProviderEntry } from '../model/contentProviderMapper';

import {
  DEFAULT_FORM_VALUES,
  SEARCH_QUERY_DEBOUNCE_DELAY,
} from '../model/contentBrowserConstants';
import { toProviderId } from '../model/contentProviderMapper';
import { resolveContentFilters } from '../model/resolveContentFilters';

export const useContentBrowserFilters = (
  providers: Accessor<Option<ContentProviderEntry>[]>,
  types: Accessor<readonly ContentType[]>,
  /** The user asked for something else: what is listed is to be read from its start. */
  onNewResults: () => void,
) => {
  const [context, { setFilters: onFiltersChange }] = useContentContext();

  const defaultContentType = () =>
    types()[0] ?? DEFAULT_FORM_VALUES.contentType;

  const query = () => context.filters?.query ?? DEFAULT_FORM_VALUES.query;

  const setFilters = (
    updates: Partial<ContentFilters>,
    options?: FiltersChangeOptions,
  ) => {
    if (providers().length === 0) {
      return;
    }

    const current = context.filters;

    const final = resolveContentFilters(
      current,
      updates,
      DEFAULT_FORM_VALUES,
      defaultContentType(),
      options?.keepsPage,
    );

    if (!final.providerId && current?.providerId) {
      final.providerId = current.providerId;
    }

    if (!isFiltersEqual(context.filters, final)) {
      onFiltersChange?.(final, options);

      // Over the current entry only typing is the user's: the rest corrects the address.
      if (!options?.keepsPage && (!options?.replace || 'query' in updates)) {
        onNewResults();
      }
    }
  };

  // Follows the query from the URL; typing overrides it until the URL query changes.
  const [typedQuery, setTypedQuery] = createSignal(() => query());

  // Typed and not yet written to the URL.
  let pendingQuery: string | undefined;

  const writeQueryLater = debounce((typed: string) => {
    pendingQuery = undefined;
    // Over the current history entry: typing is not a step to go back from.
    setFilters({ query: typed }, { replace: true });
  }, SEARCH_QUERY_DEBOUNCE_DELAY);

  const search = (typed: string) => {
    pendingQuery = typed;
    setTypedQuery(typed);
    writeQueryLater(typed);
  };

  const takePendingQuery = () => {
    const pending = pendingQuery;

    pendingQuery = undefined;
    writeQueryLater.clear();

    return pending;
  };

  // A step taken while typing carries the typed query. An unchanged one stays out: it would
  // count as a new search and reset the page.
  const takeStep = (
    updates: Partial<ContentFilters>,
    options?: FiltersChangeOptions,
  ) => {
    const pending = takePendingQuery();

    setFilters(
      pending === undefined || pending === query()
        ? updates
        : { ...updates, query: pending },
      options,
    );
  };

  // The query goes with the filters, the typed and not yet written one too.
  const clearSearch = (filterReset: Partial<ContentFilters>) => {
    takePendingQuery();
    setTypedQuery(DEFAULT_FORM_VALUES.query);
    setFilters({ ...filterReset, query: DEFAULT_FORM_VALUES.query });
  };

  // Back and forward land on an entry with its own query, which a late write would change.
  const handleHistoryMove = () => {
    takePendingQuery();

    // From the address: the router's state has not caught up yet.
    const address = Object.fromEntries(
      new URLSearchParams(window.location.search),
    );

    setTypedQuery(
      decodeContentSearchParams(address).query ?? DEFAULT_FORM_VALUES.query,
    );
  };

  onSettled(() => {
    window.addEventListener('popstate', handleHistoryMove);

    return () => window.removeEventListener('popstate', handleHistoryMove);
  });

  const currentProvider = createMemo(
    (): Option<ContentProviderEntry> | undefined => {
      const currentProviders = providers();

      const providerId = context.filters?.providerId;

      if (!providerId) {
        return;
      }

      return currentProviders.find((p) =>
        isSameProvider(toProviderId(p.value), providerId),
      );
    },
  );

  const setProvider = (provider: Option<ContentProviderEntry> | null) => {
    if (provider) {
      takeStep({ providerId: toProviderId(provider.value) });
    }
  };

  createEffect(
    () => ({ firstProvider: providers()[0], current: currentProvider() }),
    ({ firstProvider, current }) => {
      // No provider chosen yet, or the chosen one is gone (a stale id in the URL).
      if (firstProvider !== undefined && !current) {
        // An action, not a derivation: what it reads to set the filters is not followed.
        // Over the current entry: going back to it would only be corrected again.
        untrack(() =>
          takeStep(
            { providerId: toProviderId(firstProvider.value) },
            { replace: true },
          ),
        );
      }
    },
  );

  return {
    state: {
      contentType: () => context.filters?.contentType ?? types()[0],
      provider: currentProvider,
      page: () => context.filters?.page ?? DEFAULT_FORM_VALUES.page,
      pageSize: () => context.filters?.pageSize ?? DEFAULT_FORM_VALUES.pageSize,
      query,
      typedQuery,
      filters: () => context.filters,
      lock: () => context.filtersLock,
    },
    actions: {
      update: takeStep,
      setContentType: (contentType: ContentType) => {
        const current = context.filters?.contentType ?? defaultContentType();

        // From a type that is not offered, the tabs move on by themselves: no step to go back to.
        takeStep(
          { contentType },
          types().includes(current) ? undefined : { replace: true },
        );
      },
      setPage: (page: number) => takeStep({ page }),
      setPageSize: (pageSize: number) => takeStep({ pageSize }),
      search,
      clearSearch,
      setProvider,
    },
  };
};
