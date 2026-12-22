import type { Accessor, Store } from 'solid-js';

import { createContext, useContext } from 'solid-js';

import type { Instance } from '@/features/instance';

import type { ContentFiltersLock } from './contentFiltersLock';
import type { ContentFilters, ContentItem, ProviderId } from './contentItem';
import type { InstalledContentIndexStore } from './installedContentIndexStore';

export type ContentContextValue<
  T extends InstalledContentIndexStore = InstalledContentIndexStore,
> = {
  installedContentIndex: Store<T>;
  /** By content id, then by the id of the instance it is installed into. */
  installingContent: Record<string, Record<string, boolean>>;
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

// A `null` default keeps our own error: Solid 2 throws its generic one for a context without default
export const ContentContext = createContext<ContentContextType | null>(null);

export const useContentContext = () => {
  const value = useContext(ContentContext);

  if (!value) {
    throw new Error(
      'useContentContext must be used within a ContentContextProvider',
    );
  }

  return value;
};
