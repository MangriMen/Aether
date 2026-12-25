import IconMdiCheck from '~icons/mdi/check';
import IconMdiDownload from '~icons/mdi/download';
import IconMdiSwapVertical from '~icons/mdi/swap-vertical';
import { createMemo, type Accessor } from 'solid-js';

import type { ContentItem, ContentVersion } from '@/features/content';

import {
  ContentType,
  useContentContext,
  useInstallContentDialog,
} from '@/features/content';
import { useTranslation } from '@/shared/i18n';

/**
 * Installing a version into the instance of the page, or swapping the
 * installed one for it; without one, asking for the instance first. Shared by
 * the rows of the versions table and the page of a version, so they offer the
 * same thing in the same state.
 */
export const useContentVersionInstall = (
  version: Accessor<Pick<ContentVersion, 'id' | 'contentId'> | undefined>,
  item: Accessor<ContentItem | undefined>,
) => {
  const [{ t }] = useTranslation();
  const [context, actions] = useContentContext();

  const { open: openInstallDialog, isPrefetching } = useInstallContentDialog();

  const install = () => {
    const current = version();
    const currentItem = item();

    if (!current || !currentItem) {
      return;
    }

    // A modpack makes its own instance.
    if (
      !context.instanceId &&
      currentItem.contentType !== ContentType.Modpack
    ) {
      void openInstallDialog(currentItem, current.id);

      return;
    }

    actions.installContent(
      {
        id: current.contentId,
        contentType: currentItem.contentType,
        name: currentItem.name,
      },
      undefined,
      current.id,
    );
  };

  const installedVersion = createMemo(() =>
    actions.installedVersion(version()?.contentId, context.instanceId),
  );

  const isCurrentVersionInstalled = createMemo(
    () =>
      installedVersion() !== undefined && installedVersion() === version()?.id,
  );

  const isSwap = () =>
    Boolean(installedVersion()) && !isCurrentVersionInstalled();

  const icon = createMemo(() => {
    if (isCurrentVersionInstalled()) {
      return IconMdiCheck;
    }

    return isSwap() ? IconMdiSwapVertical : IconMdiDownload;
  });

  const installLabel = () => {
    if (isCurrentVersionInstalled()) {
      return t('common.installed');
    }

    return isSwap() ? t('common.swapVersion') : t('common.install');
  };

  const isInstalling = createMemo(() =>
    actions.isInstalling(version()?.contentId, context.instanceId),
  );

  return {
    install,
    icon,
    installLabel,
    isCurrentVersionInstalled,
    isInstalling: () => isPrefetching() || isInstalling(),
  };
};
