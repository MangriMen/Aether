import { createMemo, type Accessor } from 'solid-js';

import type { ContentContextActions, ProviderId } from '@/features/content';

import { useInstancesContents } from '@/features/content';
import { useInstances } from '@/features/instance';

import {
  indexInstalledContent,
  type InstalledContentIndex,
} from '../model/indexInstalledContent';

/** What the instances already have of the provider's projects. */
export const useInstalledIndex = (
  providerId: Accessor<ProviderId | undefined>,
): Pick<ContentContextActions, 'isInstalled' | 'installedVersion'> => {
  const instances = useInstances();

  const instancesContents = useInstancesContents(() =>
    (instances.data() ?? []).map((instance) => instance.id),
  );

  const index = createMemo<InstalledContentIndex>(() => {
    const provider = providerId();

    if (!provider) {
      return {};
    }

    return indexInstalledContent(
      instancesContents().map(({ instanceId, data }) => ({
        instanceId,
        files: Object.values(data() ?? {}),
      })),
      provider,
    );
  });

  const installedVersion = (
    contentId: string | undefined,
    instanceId: string | undefined,
  ) => (contentId && instanceId ? index()[contentId]?.[instanceId] : undefined);

  return {
    installedVersion,
    isInstalled: (contentId, instanceId) =>
      installedVersion(contentId, instanceId) !== undefined,
  };
};
