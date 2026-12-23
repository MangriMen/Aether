import type {
  ContentFilters,
  ContentPageSearchParams,
} from '@/features/content';
import type { Instance } from '@/features/instance';

/** The filters of the URL; the instance gives the version and loader it lacks. */
export const resolveFilters = (
  instance: Instance | undefined,
  params: ContentPageSearchParams,
): ContentFilters => ({
  page: params.page,
  pageSize: params.pageSize,
  query: params.query,
  providerId: params.providerId,
  contentType: params.contentType,
  gameVersions: params.gameVersions ?? (instance && [instance.gameVersion]),
  loaders: params.loaders ?? (instance && [instance.loader]),
});
