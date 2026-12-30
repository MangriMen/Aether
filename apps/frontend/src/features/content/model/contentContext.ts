import type { Instance } from '@/features/instance';

import { createRequiredContext } from '@/shared/utils';

import type { ContentFiltersLock } from './contentFiltersLock';
import type { ContentFilters, ContentItem, ProviderId } from './contentItem';

export type ContentContextValue = {
  providerId?: ProviderId;
  instanceId?: string;
  filters?: ContentFilters;
  filtersLock?: ContentFiltersLock;
};

export type FiltersChangeOptions = {
  /** Writes over the current history entry: the change is not a step to go back from. */
  replace?: boolean;
  /** The change asks for the same results: the page of them stays. */
  keepsPage?: boolean;
};

export type ContentContextActions = {
  /** Without an instance, the one of the page. A failure is reported, not thrown. */
  installContent: (
    item: Pick<ContentItem, 'id' | 'contentType' | 'name'>,
    instanceId?: Instance['id'],
    contentVersion?: string,
    /** Of the item; that of the page without it. */
    providerId?: ProviderId,
  ) => void;
  isInstalled: (
    contentId: string | undefined,
    instanceId: string | undefined,
  ) => boolean;
  /** Without an instance: whether the content is being installed into any. */
  isInstalling: (
    contentId: string | undefined,
    instanceId: string | undefined,
  ) => boolean;
  installedVersion: (
    contentId: string | undefined,
    instanceId: string | undefined,
  ) => string | undefined;
  setFilters?: (
    filters: ContentFilters,
    options?: FiltersChangeOptions,
  ) => void;
};

export type ContentContextType = [ContentContextValue, ContentContextActions];

export const [ContentContext, useContentContext] =
  createRequiredContext<ContentContextType>(
    'useContentContext must be used within a ContentContextProvider',
  );
