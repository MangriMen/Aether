import type { SearchParams } from '@solidjs/router';

import { isModLoader } from '@/features/minecraft';
import {
  parseSearchParamToNumber,
  parseSearchParamToString,
  parseSearchParamToStringArray,
  searchParamsToQueryString,
} from '@/shared/search-params';

import type { ContentFilters } from './contentItem';
import type { ContentPageSearchParams } from './contentPageSearchParams';

import {
  decodeCategories,
  encodeCategories,
  isContentEnvironment,
  isContentSearchSort,
  sortFilterValues,
  nonEmpty,
} from './contentFilterValues';
import { CONTENT_ROUTES } from './contentRoutes';
import { isContentType } from './contentType';

/** The page sizes the page offers; the backend refuses any other. */
export const CONTENT_PAGE_SIZES = [5, 10, 20, 30, 40, 50];

/** The largest page the backend takes (a `u32`). */
const MAX_CONTENT_PAGE = 2 ** 32 - 1;

const normalizePage = (value: number | undefined): number | undefined =>
  value !== undefined &&
  Number.isInteger(value) &&
  value >= 1 &&
  value <= MAX_CONTENT_PAGE
    ? value
    : undefined;

const normalizePageSize = (value: number | undefined): number | undefined =>
  value !== undefined && CONTENT_PAGE_SIZES.includes(value) ? value : undefined;

/** Anything but the one value the app writes is no flag. */
const parseFlag = (value: SearchParams[string]): true | undefined =>
  value === 'true' ? true : undefined;

export const decodeContentSearchParams = (
  searchParams: Partial<SearchParams>,
): ContentPageSearchParams => {
  const {
    contentType: contentType_,
    instance,
    page,
    pageSize,
    query,
    plugin,
    capability,
    gameVersions,
    loaders,
    unlockedGameVersion,
    unlockedLoader,
    categories,
    environments,
    openSource,
    sort: sort_,
  } = searchParams;

  const sort = parseSearchParamToString(sort_);

  const contentTypeString = parseSearchParamToString(contentType_);

  const contentType = isContentType(contentTypeString)
    ? contentTypeString
    : undefined;

  const pluginId = parseSearchParamToString(plugin);
  const capabilityId = parseSearchParamToString(capability);
  const provider =
    pluginId && capabilityId ? { pluginId, capabilityId } : undefined;

  return {
    instanceId: parseSearchParamToString(instance),
    page: normalizePage(parseSearchParamToNumber(page)),
    pageSize: normalizePageSize(parseSearchParamToNumber(pageSize)),
    query: parseSearchParamToString(query),
    providerId: provider,
    contentType,
    gameVersions: parseSearchParamToStringArray(gameVersions),
    // Vanilla is the search without a loader, not one to pick.
    loaders: parseSearchParamToStringArray(loaders)
      ?.filter(isModLoader)
      .filter((loader) => loader !== 'vanilla'),
    unlockedGameVersion: parseFlag(unlockedGameVersion),
    unlockedLoader: parseFlag(unlockedLoader),
    categories: nonEmpty(
      decodeCategories(parseSearchParamToStringArray(categories) ?? []),
    ),
    environments: nonEmpty(
      sortFilterValues(
        (parseSearchParamToStringArray(environments) ?? []).filter(
          isContentEnvironment,
        ),
      ),
    ),
    openSource: parseFlag(openSource),
    sort: isContentSearchSort(sort) && sort !== 'relevance' ? sort : undefined,
  };
};

export const encodeContentSearchParams = (
  filters: Partial<ContentPageSearchParams>,
): SearchParams => {
  return {
    instance: filters.instanceId,
    page: filters.page?.toString(),
    pageSize: filters.pageSize?.toString(),
    query: filters.query || undefined,
    plugin: filters.providerId?.pluginId,
    capability: filters.providerId?.capabilityId,
    contentType: filters.contentType,
    gameVersions: filters.gameVersions?.length
      ? filters.gameVersions
      : undefined,
    loaders: filters.loaders?.length ? filters.loaders : undefined,
    unlockedGameVersion: filters.unlockedGameVersion ? 'true' : undefined,
    unlockedLoader: filters.unlockedLoader ? 'true' : undefined,
    categories: nonEmpty(encodeCategories(filters.categories ?? [])),
    environments: nonEmpty(sortFilterValues(filters.environments ?? [])),
    openSource: filters.openSource ? 'true' : undefined,
    // Relevance is the search without a choice.
    sort: filters.sort === 'relevance' ? undefined : filters.sort,
  };
};

export type ContentHrefParams = {
  instanceId: string | undefined;
  providerId: { pluginId: string; capabilityId: string } | undefined;
  /** The section browsed: the content's page installs a datapack from it. */
  contentType?: ContentPageSearchParams['contentType'];
  /** Of the catalog of an instance: the unlocked filters go along. */
  filters?: ContentFilters;
};

/**
 * What of the two filters an instance gives is the user's to keep in an address. A locked one
 * stays out: a copy of the instance's value would outlive its change.
 */
export const unlockedPicks = ({
  unlockedGameVersion,
  unlockedLoader,
  gameVersions,
  loaders,
}: ContentFilters): ContentFilters => ({
  unlockedGameVersion,
  unlockedLoader,
  gameVersions: unlockedGameVersion ? gameVersions : undefined,
  loaders: unlockedLoader ? loaders : undefined,
});

const withContentQuery = (baseUrl: string, params: ContentHrefParams) => {
  const queryString = searchParamsToQueryString(
    encodeContentSearchParams({
      ...(params.instanceId && unlockedPicks(params.filters ?? {})),
      instanceId: params.instanceId,
      providerId: params.providerId,
      contentType: params.contentType,
    }),
  );

  return queryString ? `${baseUrl}?${queryString}` : baseUrl;
};

/** The browser of all content, set to install into the instance. */
export const createContentCatalogHref = (instanceId: string): string =>
  withContentQuery(CONTENT_ROUTES.CONTENT, {
    instanceId,
    providerId: undefined,
  });

/** The browser of modpacks, each of which makes an instance of its own. */
export const createModpackCatalogHref = (): string =>
  withContentQuery(CONTENT_ROUTES.CONTENT, {
    instanceId: undefined,
    providerId: undefined,
    contentType: 'modpack',
  });

export const createContentVersionsHref = (
  contentId: string,
  params: ContentHrefParams,
): string =>
  withContentQuery(CONTENT_ROUTES.CONTENT_ITEM_VERSIONS(contentId), params);

export const createContentVersionHref = (
  contentId: string,
  versionId: string,
  params: ContentHrefParams,
): string =>
  withContentQuery(
    CONTENT_ROUTES.CONTENT_VERSION(contentId, versionId),
    params,
  );

export const createContentPageHref = (
  contentId: string,
  params: ContentHrefParams,
): string => withContentQuery(CONTENT_ROUTES.CONTENT_ITEM(contentId), params);
