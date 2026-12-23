import { createMemo, type Accessor } from 'solid-js';

import { useContentContext } from '../model/contentContext';
import { type ContentItem } from '../model/contentItem';
import { ContentType } from '../model/contentType';
import { useInstallContentDialog } from './useInstallContentDialog';

export const useContentItemActions = (
  item: Accessor<ContentItem | undefined>,
) => {
  const [context, { installContent, createIsInstalling, createIsInstalled }] =
    useContentContext();

  const { open: openInstallDialog, isPrefetching } = useInstallContentDialog();

  const isInstalled = createMemo(() => {
    const isInstalledFn = createIsInstalled(
      () => item()?.id,
      () => context.instanceId,
    );
    return isInstalledFn();
  });

  const isInstalling = createMemo(() => {
    const isInstallingFn = createIsInstalling(
      () => item()?.id,
      () => context.instanceId,
    );
    return isInstallingFn();
  });

  const requestInstall = async () => {
    const currentItem = item();

    if (isInstalling() || isPrefetching() || !currentItem) {
      return;
    }

    const isSpecificInstancePage = context.instanceId;
    const isModpack = currentItem.contentType === ContentType.Modpack;

    if (isSpecificInstancePage || isModpack) {
      void installContent(currentItem);
    } else {
      await openInstallDialog(currentItem);
    }
  };

  return { isInstalled, isInstalling, isPrefetching, requestInstall };
};
