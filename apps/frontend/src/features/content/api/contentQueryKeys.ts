import type { Instance } from '@/features/instance';
import type { ContentSearchParamsDto } from '@/platform/bindings/instance';

import { instanceKeys } from '@/features/instance';

import type { ContentCompatibilityCheckParams } from '../model/compatibility';
import type {
  AtomicInstallParams,
  ContentGetParams,
  ContentGetVersionParams,
  ContentListVersionParams,
  ContentSearchCapabilitiesParams,
  ProviderId,
} from '../model/contentItem';

export const contentKeys = {
  all: ['content'] as const,
  install: () => [...contentKeys.all, 'install'] as const,
  createAndInstall: () => [...contentKeys.all, 'createAndInstall'] as const,
  byInstance: (id: string) => instanceKeys.content(id),
  providers: () => [...contentKeys.all, 'providers'] as const,
  byProvider: (provider: ProviderId) =>
    [
      ...contentKeys.providers(),
      provider.pluginId,
      provider.capabilityId,
    ] as const,
  search: (params: ContentSearchParamsDto) =>
    // Whole: a filter left out here would show the results of another search.
    [...contentKeys.byProvider(params.providerId), 'search', params] as const,
  capabilities: ({
    providerId,
    contentType,
  }: ContentSearchCapabilitiesParams) =>
    [
      ...contentKeys.byProvider(providerId),
      'capabilities',
      contentType,
    ] as const,
  // By their place in `search` and `capabilities`: after the provider.
  isSearch: (key: readonly unknown[]) => key[4] === 'search',
  isCapabilities: (key: readonly unknown[]) => key[4] === 'capabilities',
  compatibility: (
    ids: Instance['id'][],
    params: ContentCompatibilityCheckParams,
  ) =>
    [
      ...contentKeys.byProvider(params.providerId),
      'compatibility',
      ids,
      params.contentItem.id,
      params.contentItem.contentType,
      params.versionId,
    ] as const,
  get: (params: ContentGetParams) =>
    [
      ...contentKeys.byProvider(params.providerId),
      'get',
      params.contentId,
    ] as const,
  listContentVersion: (params: ContentListVersionParams) =>
    [
      ...contentKeys.byProvider(params.providerId),
      'listVersion',
      params.contentId,
    ] as const,
  getVersion: (params: ContentGetVersionParams) =>
    [
      ...contentKeys.byProvider(params.providerId),
      'getVersion',
      params.versionId,
    ] as const,
  // Not under the contents of the instance: rereading those would wait for every preview.
  previews: (instanceId: string) =>
    [...contentKeys.all, 'installPreview', instanceId] as const,
  installPreview: (data: AtomicInstallParams) =>
    [
      ...contentKeys.previews(data.instanceId),
      data.providerId.pluginId,
      data.providerId.capabilityId,
      data.contentId,
      data.contentType,
      data.contentVersion,
      data.gameVersion,
      data.loader,
    ] as const,
  dependents: (instanceId: string, contentPaths: string[]) =>
    [...contentKeys.all, 'dependents', instanceId, contentPaths] as const,
  /**
   * The key of a query with no parameters yet (`skipToken`). Never fetch it: an error stored on it
   * would be seen by every disabled query.
   */
  idle: () => [...contentKeys.all, 'idle'] as const,
} as const;
