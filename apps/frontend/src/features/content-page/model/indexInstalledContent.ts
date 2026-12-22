import type {
  ContentFile,
  InstalledContentIndexStore,
  ProviderId,
} from '@/features/content';

import { getContentIdFromUpdateInfo } from '@/features/content';

export type InstanceContents = {
  instanceId: string;
  files: ContentFile[];
};

/** The version of each project of the provider, by the instance that has it. */
export const indexInstalledContent = (
  instances: InstanceContents[],
  providerId: ProviderId,
): InstalledContentIndexStore['content'] => {
  const index: InstalledContentIndexStore['content'] = {};

  for (const { instanceId, files } of instances) {
    for (const file of files) {
      const contentId = getContentIdFromUpdateInfo(file, providerId);

      if (!file.version || !contentId) {
        continue;
      }

      index[contentId] ??= {};
      index[contentId][instanceId] ??= file.version;
    }
  }

  return index;
};
