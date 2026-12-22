import type { Instance } from '@/features/instance';
import type { ContentSearchParamsDto } from '@/platform/bindings/instance';

import { INSTANCE_QUERY_KEYS } from '@/features/instance';

import type { ContentCompatibilityCheckParams } from '../model/compatibility';
import type {
  ContentGetParams,
  ContentGetVersionParams,
  ContentListVersionParams,
  ProviderId,
} from '../model/contentItem';

export const CONTENT_QUERY_KEYS = {
  SELF: ['content'],
  INSTALL: () => [...CONTENT_QUERY_KEYS.SELF, 'install'],
  BY_INSTANCE: (id: string) => INSTANCE_QUERY_KEYS.CONTENT(id),
  PROVIDERS: () => [...CONTENT_QUERY_KEYS.SELF, 'providers'],
  BY_PROVIDER: (provider: ProviderId) => [
    ...CONTENT_QUERY_KEYS.PROVIDERS(),
    provider.pluginId,
    provider.capabilityId,
  ],
  SEARCH: (params: ContentSearchParamsDto) => [
    ...CONTENT_QUERY_KEYS.BY_PROVIDER(params.providerId),
    'search',
    params?.page,
    params?.pageSize,
    params?.query,
    params?.contentType,
    params?.gameVersions?.toString(),
    params?.loader,
  ],
  SEARCH_EMPTY: () => [...CONTENT_QUERY_KEYS.SELF, 'search', 'empty'],
  COMPATIBILITY: (
    ids: Instance['id'][],
    params: ContentCompatibilityCheckParams,
  ) => [
    ...CONTENT_QUERY_KEYS.BY_PROVIDER(params.providerId),
    'compatibility',
    ids,
    params.contentItem.id,
  ],
  COMPATIBILITY_EMPTY: () => [
    ...CONTENT_QUERY_KEYS.SELF,
    'compatibility',
    'empty',
  ],
  GET: (params: ContentGetParams) => [
    ...CONTENT_QUERY_KEYS.BY_PROVIDER(params.providerId),
    'get',
    params.contentId,
  ],
  GET_EMPTY: () => [...CONTENT_QUERY_KEYS.SELF, 'get', 'empty'],
  LIST_CONTENT_VERSION: (params: ContentListVersionParams) => [
    ...CONTENT_QUERY_KEYS.BY_PROVIDER(params.providerId),
    'list_version',
    params.contentId,
  ],
  GET_VERSION: (params: ContentGetVersionParams) => [
    ...CONTENT_QUERY_KEYS.BY_PROVIDER(params.providerId),
    'get_version',
    params.versionId,
  ],
  GET_VERSION_EMPTY: () => [...CONTENT_QUERY_KEYS.SELF, 'get_version', 'empty'],
  LIST_CONTENT_VERSION_EMPTY: () => [
    ...CONTENT_QUERY_KEYS.SELF,
    'list_version',
    'empty',
  ],
} as const;
