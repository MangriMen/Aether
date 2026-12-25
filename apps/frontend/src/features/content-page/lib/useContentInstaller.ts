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
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import { showToast } from '@/shared/ui-kit';

import { getInstallPayload } from '../model/getInstallPayload';

/** Installing from a page of content, and what is being installed now. */
export const useContentInstaller = (
  /** Read at the time of an install: the page changes under the hook. */
  page: Pick<ContentContextValue, 'instanceId' | 'providerId' | 'filters'>,
  instances: Accessor<Instance[] | undefined>,
): Pick<ContentContextActions, 'installContent' | 'isInstalling'> => {
  const { mutate } = useInstallContent();
  const pendingInstalls = usePendingContentInstalls();
  const [{ t }] = useTranslation();

  return {
    installContent: (item, instanceId, contentVersion) => {
      const targetId = instanceId ?? page.instanceId;
      const instance = instances()?.find(({ id }) => id === targetId);

      const payload = getInstallPayload({
        item,
        contentVersion,
        providerId: page.providerId,
        instanceId: targetId,
        instance,
        filters: page.filters,
      });

      if (payload) {
        // A failure is reported by the mutation itself.
        void mutate({ payload, name: item.name });
        return;
      }

      logError('Content install not started, data is missing:', {
        contentId: item.id,
        contentType: item.contentType,
        instanceId: targetId,
        providerId: page.providerId,
      });
      showToast({
        title: instance
          ? t('content.failedToInstallIntoInstance', {
              name: item.name,
              instance: instance.name,
            })
          : t('content.failedToInstall', { name: item.name }),
        // With a provider, what is missing is the game version of the instance.
        description: page.providerId
          ? t('content.instanceUnavailable')
          : undefined,
        variant: 'destructive',
      });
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
