import IconMdiCheck from '~icons/mdi/check';
import IconMdiDownload from '~icons/mdi/download';
import IconMdiSwapVertical from '~icons/mdi/swap-vertical';
import { createMemo, type Accessor } from 'solid-js';

import type { ContentItem, ContentVersion } from '@/features/content';

import {
  ContentType,
  useCheckedInstall,
  useContentContext,
  useContentMisfit,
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
  version: Accessor<
    | Pick<
        ContentVersion,
        | 'id'
        | 'contentId'
        | 'versionNumber'
        | 'gameVersions'
        | 'loaders'
        | 'files'
      >
    | undefined
  >,
  item: Accessor<ContentItem | undefined>,
) => {
  const [{ t }] = useTranslation();
  const [context, actions] = useContentContext();

  const { open: openInstallDialog, isPrefetching } = useInstallContentDialog();
  const { installChecked, isChecking } = useCheckedInstall();

  const misfit = useContentMisfit(() => {
    const current = version();
    const currentItem = item();

    return (
      current &&
      currentItem && {
        contentType: currentItem.contentType,
        gameVersions: current.gameVersions,
        loaders: current.loaders,
        files: current.files,
        isVersion: true,
      }
    );
  });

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
      void openInstallDialog(currentItem, current);

      return;
    }

    void installChecked(currentItem, current, () =>
      actions.installContent(
        {
          id: current.contentId,
          contentType: currentItem.contentType,
          name: currentItem.name,
        },
        undefined,
        current.id,
      ),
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

  /** With a number, for a button that stands apart from the version's name. */
  const installLabel = (number?: string) => {
    if (isCurrentVersionInstalled()) {
      return t('common.installed');
    }

    if (number === undefined) {
      return isSwap() ? t('common.swapVersion') : t('common.install');
    }

    return isSwap()
      ? t('contentVersion.swapNumber', { number })
      : t('contentVersion.installNumber', { number });
  };

  const isInstalling = createMemo(() =>
    actions.isInstalling(version()?.contentId, context.instanceId),
  );

  return {
    install,
    icon,
    installLabel,
    isCurrentVersionInstalled,
    isInstalling: () => isPrefetching() || isChecking() || isInstalling(),
    /** The install itself, without the checks before it. */
    isOnItsWay: isInstalling,
    misfit: () =>
      isCurrentVersionInstalled() || isInstalling() ? undefined : misfit(),
  };
};
