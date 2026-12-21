import type { Accessor } from 'solid-js';

import { createEffect, createMemo, untrack } from 'solid-js';

import type { ContentFilters, ContentType } from '@/features/content';
import type { Option } from '@/shared/ui-kit';

import { useContentContext } from '@/features/content';

import type { ContentProviderEntry } from '../model/contentProviderMapper';

import { DEFAULT_FORM_VALUES } from '../model/contentBrowserConstants';
import { isFiltersEqual } from '../model/isFilterEqual';
import { resolveContentFilters } from '../model/resolveContentFilters';

// useContentBrowserFilters.ts
export const useContentBrowserFilters = (
  providers: Accessor<Option<ContentProviderEntry>[]>,
  types: Accessor<readonly ContentType[]>,
) => {
  const [context, { setFilters: onFiltersChange }] = useContentContext();

  const defaultContentType = () =>
    types()[0] ?? DEFAULT_FORM_VALUES.contentType;

  const setFilters = (updates: Partial<ContentFilters>) => {
    if (providers().length === 0) {
      return;
    }

    const current = context.filters;

    const final = resolveContentFilters(
      current,
      updates,
      DEFAULT_FORM_VALUES,
      defaultContentType(),
    );

    if (!final.providerId && current?.providerId) {
      final.providerId = current.providerId;
    }

    if (!isFiltersEqual(context.filters, final)) {
      onFiltersChange?.(final);
    }
  };

  const currentProvider = createMemo(
    (): Option<ContentProviderEntry> | undefined => {
      const currentProviders = providers();

      const providerId = context.filters?.providerId;

      if (!providerId) {
        return;
      }

      return currentProviders.find(
        (p) =>
          p.value.pluginId === providerId.pluginId &&
          p.value.capability.id === providerId.capabilityId,
      );
    },
  );

  const setProvider = (provider: Option<ContentProviderEntry> | null) => {
    if (provider) {
      setFilters({
        providerId: {
          pluginId: provider.value.pluginId,
          capabilityId: provider.value.capability.id,
        },
      });
    }
  };

  createEffect(
    () => ({ firstProvider: providers()[0], current: currentProvider() }),
    ({ firstProvider, current }) => {
      // No provider chosen yet, or the chosen one is gone (a stale id in the URL).
      if (firstProvider !== undefined && !current) {
        // An action, not a derivation: what it reads to set the filters is not followed.
        untrack(() => setProvider(firstProvider));
      }
    },
  );

  return {
    state: {
      contentType: () => context.filters?.contentType ?? types()[0],
      provider: currentProvider,
      page: () => context.filters?.page ?? DEFAULT_FORM_VALUES.page,
      pageSize: () => context.filters?.pageSize ?? DEFAULT_FORM_VALUES.pageSize,
      query: () => context.filters?.query ?? DEFAULT_FORM_VALUES.query,
      gameVersions: () => context.filters?.gameVersions,
      loader: () => context.filters?.loaders?.[0],
    },
    actions: {
      setContentType: (contentType: ContentType) => setFilters({ contentType }),
      setPage: (page: number) => setFilters({ page }),
      setPageSize: (pageSize: number) => setFilters({ pageSize }),
      setQuery: (query: string) => setFilters({ query }),
      setProvider,
    },
  };
};
