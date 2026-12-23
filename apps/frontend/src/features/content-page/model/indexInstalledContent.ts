import type { ContentFile, ProviderId } from '@/features/content';

import { getContentIdFromUpdateInfo } from '@/features/content';

export type InstanceContents = {
  instanceId: string;
  files: ContentFile[];
};

/** Project id → instance id → the installed version. */
export type InstalledContentIndex = Record<
  string,
  Record<string, string | undefined>
>;

/** The version of each project of the provider, by the instance that has it. */
export const indexInstalledContent = (
  instances: InstanceContents[],
  providerId: ProviderId,
): InstalledContentIndex => {
  const index: InstalledContentIndex = {};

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
