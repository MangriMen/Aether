import { useQueryClient } from '@tanstack/solid-query';
import { createSignal } from 'solid-js';

import { instanceCache } from '@/features/instance';
import { showDialog } from '@/shared/dialogs';
import { createIsDisposed } from '@/shared/utils';

import { usePrefetchCompatibility } from '../api/contentQueries';
import { useContentContext } from '../model/contentContext';
import { type ContentItem, type ContentVersion } from '../model/contentItem';
import { InstallContentDialog } from '../ui/InstallContentDialog';

/**
 * Asks which instance to install into, where the page has none: the item, or one version of it
 * when `versionId` is given.
 */
export const useInstallContentDialog = () => {
  const [
    context,
    { installContent, isInstalling, isInstalled, installedVersion },
  ] = useContentContext();

  const [isPrefetching, setIsPrefetching] = createSignal(false);

  const prefetchCompatibilityQuery = usePrefetchCompatibility();
  const queryClient = useQueryClient();

  // The check takes a while: a user who has left the page by then is not interrupted.
  const isLeft = createIsDisposed();

  const open = async (item: ContentItem, versionId?: ContentVersion['id']) => {
    if (isPrefetching()) {
      return;
    }

    setIsPrefetching(true);

    try {
      await prefetchCompatibilityQuery(instanceCache.getData.ids(queryClient), {
        providerId: context.providerId,
        contentItem: item,
        versionId: versionId ?? null,
      });
    } catch {
      /* The dialog shows the failure of the check. */
    } finally {
      setIsPrefetching(false);
    }

    if (isLeft()) {
      return;
    }

    showDialog('installContent', InstallContentDialog, {
      item,
      versionId,
      manager: {
        providerId: () => context.providerId,
        installContent: (content, instanceId) =>
          installContent(content, instanceId, versionId),
        isInstalling,
        // With a version asked for, another one installed is not "installed": it gets swapped.
        isInstalled: versionId
          ? (contentId, instanceId) =>
              installedVersion(contentId, instanceId) === versionId
          : isInstalled,
      },
    });
  };

  return { open, isPrefetching };
};
