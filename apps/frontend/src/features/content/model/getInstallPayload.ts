import type { Instance } from '@/features/instance';

import type {
  ContentFilters,
  ContentItem,
  InstallContentParams,
  ProviderId,
} from './contentItem';

import { ContentType, isAtomicContentType } from './contentType';
import { getInstallLoader } from './getInstallLoader';

export type InstallRequest = {
  /** The name is what the task of the install goes by. */
  item: Pick<ContentItem, 'id' | 'contentType'> &
    Partial<Pick<ContentItem, 'name'>>;
  contentVersion: string | undefined;
  providerId: ProviderId | undefined;
  /** A modpack makes its own instance: it takes none of the three below. */
  instanceId: string | undefined;
  instance: Pick<Instance, 'gameVersion' | 'loader'> | undefined;
  filters: ContentFilters | undefined;
};

/** The same install, of the content alone; a modpack has nothing to leave out. */
export const withoutDependencies = (
  payload: InstallContentParams,
): InstallContentParams =>
  payload.type === 'atomic'
    ? { type: 'atomic', data: { ...payload.data, skipDependencies: true } }
    : payload;

/** What to ask the backend to install, unless something needed for it is missing. */
export const getInstallPayload = ({
  item,
  contentVersion,
  providerId,
  instanceId,
  instance,
  filters,
}: InstallRequest): InstallContentParams | undefined => {
  if (!item.id || !providerId) {
    return undefined;
  }

  if (item.contentType === ContentType.Modpack) {
    return {
      type: 'modpack',
      data: { contentVersion, contentId: item.id, providerId },
    };
  }

  const gameVersion = instance?.gameVersion ?? filters?.gameVersions?.[0];

  if (!instanceId || !gameVersion || !isAtomicContentType(item.contentType)) {
    return undefined;
  }

  return {
    type: 'atomic',
    data: {
      instanceId,
      gameVersion,
      loader: getInstallLoader(
        item.contentType,
        instance?.loader,
        filters?.loaders?.[0],
      ),
      contentId: item.id,
      contentType: item.contentType,
      contentName: item.name,
      contentVersion,
      providerId,
    },
  };
};
