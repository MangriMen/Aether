import type { ContentInstallParamsDto } from '@/platform/bindings/instance';

import {
  getTranslatedError,
  isCancelledError,
  isLauncherError,
  type LauncherError,
} from '@/features/errors';
import { useInstanceName } from '@/features/instance';
import { offerTaskRetry } from '@/features/progress';
import { SettingsTab, useSettingsSearchParams } from '@/features/settings';
import { useTranslation, type TFunction } from '@/shared/i18n';
import { showToast } from '@/shared/ui-kit';

import { useFileHeldByGame } from '../lib/useFileHeldByGame';
import { withoutDependencies } from '../model/getInstallPayload';
import {
  bringsDependencies,
  previewsDependencies,
} from '../model/installPreview';
import { showContentNotInstalled } from '../ui/showContentNotInstalled';
import { showInstallFailed } from '../ui/showInstallFailed';
import { useFetchInstallPreview } from './installPreviewQueries';

export interface ContentInstall {
  payload: ContentInstallParamsDto;
  /** Of the project, for the messages. */
  name: string;
  /** Run again after a failure: the instance is asked anew what it runs. */
  isRetry?: boolean;
  /** The instance was made for this content: a failure says that the instance is there. */
  isNewInstance?: boolean;
}

const isInstanceError = (err: unknown, code: string): err is LauncherError =>
  isLauncherError(err) && err.type === 'instance' && err.payload.code === code;

/** Nothing failed where the install asked for is already running: says so. */
const reportedAsRunning = (err: unknown, t: TFunction): boolean => {
  if (!isInstanceError(err, 'CONTENT_ALREADY_INSTALLING')) {
    return false;
  }

  showToast({ title: getTranslatedError(err, t) });

  return true;
};

/**
 * After a failed install: whether trying without what the content needs makes sense. The failure
 * does not name the file, so any content that brings something gets the way round.
 */
const useCanInstallAlone = () => {
  const fetchPreview = useFetchInstallPreview();

  return async (payload: ContentInstallParamsDto, err: unknown) => {
    if (
      payload.type !== 'atomic' ||
      payload.data.skipDependencies ||
      !previewsDependencies(payload.data.contentType) ||
      isInstanceError(err, 'PLATFORM_PROVIDER_NOT_CHOSEN') ||
      isInstanceError(err, 'NOT_FOUND')
    ) {
      return false;
    }

    const preview = await fetchPreview(payload);

    return Boolean(preview && bringsDependencies(preview));
  };
};

/** The offer to pick a provider, for the errors that only a choice of one gets past. */
const useProviderChoiceOffer = () => {
  const settingsParams = useSettingsSearchParams();

  return (err: unknown) =>
    isInstanceError(err, 'PLATFORM_PROVIDER_NOT_CHOSEN')
      ? () => settingsParams.open(SettingsTab.ContentProviders)
      : undefined;
};

/** Says that an install failed, with what can be done about it; `run` starts it again. */
export const useReportInstallFailure = () => {
  const [{ t }] = useTranslation();
  const instanceName = useInstanceName();
  const providerChoiceOffer = useProviderChoiceOffer();
  const canInstallAlone = useCanInstallAlone();
  const fileHeldByGame = useFileHeldByGame();

  return (
    err: unknown,
    install: ContentInstall,
    run: (install: ContentInstall) => void,
  ) => {
    // Called off by the user: nothing to report.
    if (isCancelledError(err) || reportedAsRunning(err, t)) {
      return;
    }

    const { payload, name, isNewInstance } = install;
    const onChooseProvider = providerChoiceOffer(err);
    const isInstanceGone = isInstanceError(err, 'NOT_FOUND');

    // A modpack makes its own instance, and an instance removed since has no name to give.
    if (payload.type === 'modpack' || (isNewInstance && isInstanceGone)) {
      showInstallFailed({
        title: t('content.failedToInstall', { name }),
        err,
        t,
        onChooseProvider,
      });
      return;
    }

    const retry = () => run({ ...install, isRetry: true });
    // Asked now: the game may be gone by the time the name is here.
    const description = fileHeldByGame(err, payload.data.instanceId);

    if (!isInstanceGone) {
      offerTaskRetry(payload.data, retry, description !== undefined);
    }

    const installAlone = {
      offered: canInstallAlone(payload, err),
      onClick: () =>
        run({
          ...install,
          payload: withoutDependencies(payload),
          isRetry: true,
        }),
    };

    void instanceName(payload.data.instanceId).then((instance) => {
      if (isNewInstance) {
        showContentNotInstalled({
          title: t('content.target.notInstalled', { instance, name }),
          err,
          t,
          onRetry: retry,
          onChooseProvider,
          installAlone,
        });
        return;
      }

      showInstallFailed({
        title: t('content.failedToInstallIntoInstance', { name, instance }),
        err,
        t,
        onChooseProvider,
        installAlone,
        description,
      });
    });
  };
};
