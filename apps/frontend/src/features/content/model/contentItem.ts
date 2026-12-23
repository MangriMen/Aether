import type {
  AtomicInstallParamsDto,
  ContentGetParamsDto,
  ContentGetVersionParamsDto,
  ContentInstallParamsDto,
  ContentItemDto,
  ContentListVersionParamsDto,
  ContentSearchParamsDto,
  ContentSearchResultDto,
  ContentVersionDependencyDto,
  ContentVersionDependencyTypeDto,
  ContentVersionDto,
  ContentVersionFileDto,
  ContentVersionTypeDto,
  ModpackInstallParamsDto,
  ProviderIdDto,
} from '@/platform/bindings/instance';

import { ContentType } from './contentType';

export type ProviderId = ProviderIdDto;

export type ContentItem = ContentItemDto;

export const isSameProvider = (
  a: ProviderId | undefined,
  b: ProviderId | undefined,
): boolean =>
  a?.pluginId === b?.pluginId && a?.capabilityId === b?.capabilityId;

/**
 * Modrinth reports a datapack as a mod, and a single item does not say which
 * section it was opened from: the built-in provider installs it as that section.
 */
export const toSectionContentItem = (
  item: ContentItem,
  section: ContentType | undefined,
  providerId: ProviderId | undefined,
): ContentItem =>
  section === ContentType.DataPack &&
  item.contentType === ContentType.Mod &&
  providerId?.pluginId === 'aether' &&
  providerId.capabilityId === 'modrinth'
    ? { ...item, contentType: ContentType.DataPack }
    : item;

export interface ContentSearchParams extends Omit<
  ContentSearchParamsDto,
  'page' | 'pageSize'
> {
  page: number;
  pageSize: number;
}

export interface ContentSearchResponse extends Omit<
  ContentSearchResultDto,
  'page' | 'pageSize' | 'pageCount'
> {
  page: number;
  pageSize: number;
  pageCount: number;
}

/** @public Dto alias, kept while unused (ARCHITECTURE.md, Checks). */
export type AtomicInstallParams = AtomicInstallParamsDto;

/** @public Dto alias, kept while unused (ARCHITECTURE.md, Checks). */
export type ModpackInstallParams = ModpackInstallParamsDto;

export type InstallContentParams = ContentInstallParamsDto;

export interface ContentFilters {
  page?: number;
  pageSize?: number;
  query?: string;
  providerId?: ProviderId;
  contentType?: ContentType;
  gameVersions?: string[];
  loaders?: string[];
}

/** @public Dto alias, kept while unused (ARCHITECTURE.md, Checks). */
export type ContentVersionDependencyType = ContentVersionDependencyTypeDto;

/** @public Dto alias, kept while unused (ARCHITECTURE.md, Checks). */
export type ContentVersionDependency = ContentVersionDependencyDto;

/** @public Dto alias, kept while unused (ARCHITECTURE.md, Checks). */
export type ContentVersionType = ContentVersionTypeDto;

interface ContentVersionFile extends Omit<ContentVersionFileDto, 'size'> {
  size: number;
}

export interface ContentVersion extends Omit<
  ContentVersionDto,
  'downloads' | 'files'
> {
  downloads: number;
  files: ContentVersionFile[];
}

export type ContentGetParams = ContentGetParamsDto;

export type ContentListVersionParams = ContentListVersionParamsDto;

export type ContentGetVersionParams = ContentGetVersionParamsDto;
