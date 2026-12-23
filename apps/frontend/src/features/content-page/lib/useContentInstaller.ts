import type { Accessor } from 'solid-js';

import type {
  ContentContextActions,
  ContentContextValue,
} from '@/features/content';
import type { Instance } from '@/features/instance';

import {
  useInstallContent,
  usePendingContentInstalls,
} from '@/features/content';

import { getInstallPayload } from '../model/getInstallPayload';

/** Installing from a page of content, and what is being installed now. */
export const useContentInstaller = (
  /** Read at the time of an install: the page changes under the hook. */
  page: Pick<ContentContextValue, 'instanceId' | 'providerId' | 'filters'>,
  instances: Accessor<Instance[] | undefined>,
): Pick<ContentContextActions, 'installContent' | 'isInstalling'> => {
  const { mutate } = useInstallContent();
  const pendingInstalls = usePendingContentInstalls();

  return {
    installContent: (item, instanceId, contentVersion) => {
      const targetId = instanceId ?? page.instanceId;

      const payload = getInstallPayload({
        item,
        contentVersion,
        providerId: page.providerId,
        instanceId: targetId,
        instance: instances()?.find(({ id }) => id === targetId),
        filters: page.filters,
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
