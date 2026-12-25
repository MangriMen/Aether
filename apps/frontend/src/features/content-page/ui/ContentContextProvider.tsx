import type { JSX } from '@solidjs/web';

import { type Component, omit } from 'solid-js';

import type {
  ContentContextType,
  ContentContextValue,
  ContentFilters,
  ContentFiltersLock,
  FiltersChangeOptions,
  ProviderId,
} from '@/features/content';

import { ContentContext } from '@/features/content';
import { useInstances } from '@/features/instance';

import { useContentInstaller } from '../lib/useContentInstaller';
import { useInstalledIndex } from '../lib/useInstalledIndex';

export type ContentContextProviderProps = {
  children: JSX.Element;
  instanceId: string | undefined;
  providerId: ProviderId | undefined;
  filters: ContentFilters | undefined;
  filtersLock: ContentFiltersLock | undefined;
  onFiltersChange?: (
    filters: ContentFilters,
    options?: FiltersChangeOptions,
  ) => void;
};

export const ContentContextProvider: Component<ContentContextProviderProps> = (
  props,
) => {
  const others = omit(
    props,
    'instanceId',
    'providerId',
    'filters',
    'filtersLock',
    'onFiltersChange',
  );

  const value: ContentContextValue = {
    get instanceId() {
      return props.instanceId;
    },
    get providerId() {
      return props.providerId;
    },
    get filters() {
      return props.filters;
    },
    get filtersLock() {
      return props.filtersLock;
    },
  };

  const instances = useInstances();

  const context: ContentContextType = [
    value,
    {
      ...useInstalledIndex(
        () => props.providerId,
        instances.data,
        () => props.instanceId,
      ),
      ...useContentInstaller(value, instances.data),
      setFilters: (filters, options) => {
        props.onFiltersChange?.(filters, options);
      },
    },
  ];

  return <ContentContext value={context} {...others} />;
};
