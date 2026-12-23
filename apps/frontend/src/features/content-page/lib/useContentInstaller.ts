import type { Accessor } from 'solid-js';

import type {
  ContentContextActions,
  ContentFilters,
  ProviderId,
} from '@/features/content';

import {
  useInstallContent,
  usePendingContentInstalls,
} from '@/features/content';
import { useInstances } from '@/features/instance';

import { getInstallPayload } from '../model/getInstallPayload';

export type ContentInstallerPage = {
  instanceId: Accessor<string | undefined>;
  providerId: Accessor<ProviderId | undefined>;
  filters: Accessor<ContentFilters | undefined>;
};

/** Installing from a page of content, and what is being installed now. */
export const useContentInstaller = (
  page: ContentInstallerPage,
): Pick<ContentContextActions, 'installContent' | 'isInstalling'> => {
  const instances = useInstances();

  const { mutate } = useInstallContent();
  const pendingInstalls = usePendingContentInstalls();

  return {
    installContent: (item, instanceId, contentVersion) => {
      const targetId = instanceId ?? page.instanceId();

      const payload = getInstallPayload({
        item,
        contentVersion,
        providerId: page.providerId(),
        instanceId: targetId,
        instance: instances.data()?.find(({ id }) => id === targetId),
        filters: page.filters(),
      });

      if (payload) {
        // A failure is reported by the mutation itself.
        void mutate(payload);
      }
    },
    isInstalling: (contentId, instanceId) =>
      Boolean(contentId) &&
      pendingInstalls().some(
        ({ type, data }) =>
          data.contentId === contentId &&
          // A modpack makes its own instance: it shows as installing in every place.
          (type === 'modpack' || !instanceId || data.instanceId === instanceId),
      ),
  };
};
