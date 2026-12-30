import type { Accessor } from 'solid-js';

import type {
  ContentContextActions,
  ContentContextValue,
  PendingContentInstall,
} from '@/features/content';
import type { Instance } from '@/features/instance';

import {
  getInstallPayload,
  useContentInstallStore,
  useInstallContent,
  usePendingContentInstalls,
} from '@/features/content';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import { showToast } from '@/shared/ui-kit';

/** Installing from a page of content, and what is being installed now. */
export const useContentInstaller = (
  /** Read at the time of an install: the page changes under the hook. */
  page: Pick<
    ContentContextValue,
    'instanceId' | 'providerId' | 'filters' | 'filtersLock'
  >,
  instances: Accessor<Instance[] | undefined>,
): Pick<ContentContextActions, 'installContent' | 'isInstalling'> => {
  const { mutate } = useInstallContent();
  const pendingInstalls = usePendingContentInstalls();
  const [runningInstalls] = useContentInstallStore();
  const [{ t }] = useTranslation();

  return {
    installContent: (item, instanceId, contentVersion, itemProviderId) => {
      const targetId = instanceId ?? page.instanceId;
      const providerId = itemProviderId ?? page.providerId;
      const instance = instances()?.find(({ id }) => id === targetId);
      // Should the page's instance not be listed, the filters stand in for it. An unlocked
      // one holds another version or loader, so what the instance gives is taken instead.
      const lock = targetId === page.instanceId ? page.filtersLock : undefined;
      const filters = lock
        ? {
            gameVersions: lock.gameVersion && [lock.gameVersion.value],
            loaders: lock.loader && [lock.loader.value],
          }
        : page.filters;

      const payload = getInstallPayload({
        item,
        contentVersion,
        providerId,
        instanceId: targetId,
        instance,
        filters,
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
        providerId,
      });
      showToast({
        title: instance
          ? t('content.failedToInstallIntoInstance', {
              name: item.name,
              instance: instance.name,
            })
          : t('content.failedToInstall', { name: item.name }),
        // With a provider, what is missing is the game version of the instance.
        description: providerId ? t('content.instanceUnavailable') : undefined,
        variant: 'destructive',
      });
    },
    isInstalling: (contentId, instanceId) => {
      // The mutation tells at once, the store also of installs begun before a reload.
      const installs: PendingContentInstall[] = [
        ...pendingInstalls(),
        ...Object.values(runningInstalls.installs).map((install) => ({
          contentId: install.contentId,
          instanceId: install.instanceId ?? null,
        })),
      ];

      return (
        Boolean(contentId) &&
        installs.some(
          (install) =>
            install.contentId === contentId &&
            (!instanceId ||
              // A modpack makes its own instance: it shows as installing in every place.
              (install.instanceId
                ? install.instanceId === instanceId
                : !install.notInstanceIds?.includes(instanceId))),
        )
      );
    },
  };
};
