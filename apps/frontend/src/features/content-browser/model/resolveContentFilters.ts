import type { ContentFilters, ContentType } from '@/features/content';

import type { DEFAULT_FORM_VALUES } from './contentBrowserConstants';

export const resolveContentFilters = (
  current: ContentFilters | undefined,
  updates: Partial<ContentFilters>,
  defaults: typeof DEFAULT_FORM_VALUES,
  defaultContentType: ContentType,
  /** The updates ask for the same results. */
  keepsPage?: boolean,
): ContentFilters => {
  const isPaginationOnly =
    updates.page !== undefined && Object.keys(updates).length === 1;
  // A new query is a new search, whatever comes with it.
  const isSameSearch = keepsPage && updates.query === undefined;
  // Reset page to 1 if any filter other than page itself is changed
  const resetPage = isSameSearch ? current?.page : defaults.page;

  const next: ContentFilters = {
    ...current,
    ...updates,
    page: isPaginationOnly ? updates.page : (resetPage ?? defaults.page),
  };

  return {
    ...next,
    page: next.page === defaults.page ? undefined : next.page,
    pageSize: next.pageSize === defaults.pageSize ? undefined : next.pageSize,
    query: next.query === defaults.query ? undefined : next.query,
    contentType:
      next.contentType === defaultContentType ? undefined : next.contentType,
  };
};
