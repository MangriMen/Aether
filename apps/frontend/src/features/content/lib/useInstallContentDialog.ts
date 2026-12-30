import { useQueryClient } from '@tanstack/solid-query';
import { createSignal, snapshot } from 'solid-js';

import { instanceCache } from '@/features/instance';
import { showDialog } from '@/shared/dialogs';
import { createIsDisposed } from '@/shared/utils';

import type { ContentItem } from '../model/contentItem';
import type { InstallContentDialogProps } from '../ui/InstallContentDialog';

import { usePrefetchCompatibility } from '../api/contentQueries';
import { useContentContext } from '../model/contentContext';
import { InstallContentDialog } from '../ui/InstallContentDialog';

/**
 * Asks which instance to install into, where the page has none: the item, or one version of it
 * when `version` is given.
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

  const open = async (
    item: ContentItem,
    version?: InstallContentDialogProps['version'],
  ) => {
    if (isPrefetching()) {
      return;
    }

    setIsPrefetching(true);

    // Copies: they outlive the press, in a command and in a dialog outside the page.
    const providerId = context.providerId && { ...context.providerId };
    const filters = context.filters && snapshot(context.filters);
    const asked = version && snapshot(version);

    try {
      await prefetchCompatibilityQuery(instanceCache.getData.ids(queryClient), {
        providerId,
        contentItem: snapshot(item),
        versionId: asked?.id ?? null,
      });
    } catch {
      /* The dialog lists the instances without verdicts. */
    } finally {
      setIsPrefetching(false);
    }

    if (isLeft()) {
      return;
    }

    showDialog('installContent', InstallContentDialog, {
      item,
      version: asked,
      filters,
      manager: {
        providerId: () => providerId,
        installContent: (content, instanceId, chosenVersion) =>
          installContent(
            content,
            instanceId,
            chosenVersion ?? asked?.id,
            providerId,
          ),
        isInstalling,
        // With a version asked for, another one installed is not "installed": it gets swapped.
        isInstalled: asked
          ? (contentId, instanceId) =>
              installedVersion(contentId, instanceId) === asked.id
          : isInstalled,
        hasOtherVersion: asked
          ? (contentId, instanceId) => {
              const there = installedVersion(contentId, instanceId);

              return there !== undefined && there !== asked.id;
            }
          : undefined,
      },
    });
  };

  return { open, isPrefetching };
};
