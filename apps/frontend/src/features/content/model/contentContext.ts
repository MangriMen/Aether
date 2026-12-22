import type { Accessor, Store } from 'solid-js';

import type { Instance } from '@/features/instance';

import { createRequiredContext } from '@/shared/utils';

import type { ContentFiltersLock } from './contentFiltersLock';
import type { ContentFilters, ContentItem, ProviderId } from './contentItem';
import type { InstalledContentIndexStore } from './installedContentIndexStore';

export type ContentContextValue<
  T extends InstalledContentIndexStore = InstalledContentIndexStore,
> = {
  installedContentIndex: Store<T>;
  providerId?: ProviderId;
  instanceId?: string;
  filters?: ContentFilters;
  filtersLock?: ContentFiltersLock;
};

export type ContentContextActions = {
  installContent: (
    item: Pick<ContentItem, 'id' | 'contentType'>,
    instanceId?: Instance['id'],
    contentVersion?: string,
  ) => Promise<void>;
  createIsInstalled: (
    contentId: Accessor<string | undefined>,
    instanceId: Accessor<string | undefined>,
  ) => Accessor<boolean>;
  /** Without an instance: whether the content is being installed into any. */
  createIsInstalling: (
    contentId: Accessor<string | undefined>,
    instanceId: Accessor<string | undefined>,
  ) => Accessor<boolean>;
  createInstalledVersion: (
    contentId: Accessor<string | undefined>,
    instanceId: Accessor<string | undefined>,
  ) => Accessor<string | undefined>;
  setFilters?: (filters: ContentFilters) => void;
};

export type ContentContextType = [ContentContextValue, ContentContextActions];

export const [ContentContext, useContentContext] =
  createRequiredContext<ContentContextType>(
    'useContentContext must be used within a ContentContextProvider',
  );
