import { createMemo, type Accessor } from 'solid-js';

import type { ContentContextActions, ProviderId } from '@/features/content';
import type { Instance } from '@/features/instance';

import { useInstancesContents } from '@/features/content';

import {
  indexInstalledContent,
  type InstalledContentIndex,
} from '../model/indexInstalledContent';

/**
 * What the instances already have of the provider's projects. A page for one instance asks about
 * that one alone, so the others are not read.
 */
export const useInstalledIndex = (
  providerId: Accessor<ProviderId | undefined>,
  instances: Accessor<Instance[] | undefined>,
  pageInstanceId: Accessor<string | undefined>,
): Pick<ContentContextActions, 'isInstalled' | 'installedVersion'> => {
  const instancesContents = useInstancesContents(() => {
    const only = pageInstanceId();

    return (instances() ?? [])
      .map((instance) => instance.id)
      .filter((id) => !only || id === only);
  });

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
