import type { Instance } from '@/features/instance';
import type { ContentSearchParamsDto } from '@/platform/bindings/instance';

import { instanceKeys } from '@/features/instance';

import type { ContentCompatibilityCheckParams } from '../model/compatibility';
import type {
  ContentGetParams,
  ContentGetVersionParams,
  ContentListVersionParams,
  ProviderId,
} from '../model/contentItem';

export const contentKeys = {
  all: ['content'] as const,
  install: () => [...contentKeys.all, 'install'] as const,
  byInstance: (id: string) => instanceKeys.content(id),
  providers: () => [...contentKeys.all, 'providers'] as const,
  byProvider: (provider: ProviderId) =>
    [
      ...contentKeys.providers(),
      provider.pluginId,
      provider.capabilityId,
    ] as const,
  search: (params: ContentSearchParamsDto) =>
    [
      ...contentKeys.byProvider(params.providerId),
      'search',
      params?.page,
      params?.pageSize,
      params?.query,
      params?.contentType,
      params?.gameVersions?.toString(),
      params?.loader,
    ] as const,
  searchEmpty: () => [...contentKeys.all, 'search', 'empty'] as const,
  compatibility: (
    ids: Instance['id'][],
    params: ContentCompatibilityCheckParams,
  ) =>
    [
      ...contentKeys.byProvider(params.providerId),
      'compatibility',
      ids,
      params.contentItem.id,
    ] as const,
  compatibilityEmpty: () =>
    [...contentKeys.all, 'compatibility', 'empty'] as const,
  get: (params: ContentGetParams) =>
    [
      ...contentKeys.byProvider(params.providerId),
      'get',
      params.contentId,
    ] as const,
  getEmpty: () => [...contentKeys.all, 'get', 'empty'] as const,
  listContentVersion: (params: ContentListVersionParams) =>
    [
      ...contentKeys.byProvider(params.providerId),
      'list_version',
      params.contentId,
    ] as const,
  getVersion: (params: ContentGetVersionParams) =>
    [
      ...contentKeys.byProvider(params.providerId),
      'get_version',
      params.versionId,
    ] as const,
  getVersionEmpty: () => [...contentKeys.all, 'get_version', 'empty'] as const,
  listContentVersionEmpty: () =>
    [...contentKeys.all, 'list_version', 'empty'] as const,
} as const;
